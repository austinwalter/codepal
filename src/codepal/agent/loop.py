"""ReAct agent loop implementation."""

import platform
import sys
from pathlib import Path
from typing import Any, AsyncGenerator

import anthropic

from codepal.agent.context import ConversationContext
from codepal.agent.prompts import build_system_prompt
from codepal.config import get_settings
from codepal.tools.registry import ToolRegistry


class AgentLoop:
    """ReAct agent loop for processing user requests.

    The agent follows a Reasoning + Acting pattern:
    1. Receive user message
    2. Send to Claude API with available tools
    3. Process response - execute any tool calls
    4. Loop back to step 2 with tool results until done
    """

    def __init__(
        self,
        tool_registry: ToolRegistry,
        system_prompt: str | None = None,
        append_system_prompt: str | None = None,
    ) -> None:
        """Initialize the agent loop.

        Args:
            tool_registry: Registry of available tools
            system_prompt: Custom system prompt (replaces default)
            append_system_prompt: Text to append to the default system prompt
        """
        self.settings = get_settings()
        self.client = anthropic.Anthropic(api_key=self.settings.anthropic_api_key)
        self.tools = tool_registry
        self.context = ConversationContext()

        # Build system prompt
        if system_prompt:
            # Use custom system prompt directly
            self.context.system_prompt = system_prompt
        else:
            # Use default system prompt
            self.context.system_prompt = build_system_prompt(
                cwd=str(Path.cwd()),
                platform=f"{sys.platform} ({platform.system()} {platform.release()})",
            )

        # Append additional instructions if provided
        if append_system_prompt:
            self.context.system_prompt += f"\n\n{append_system_prompt}"

    async def run(
        self,
        user_message: str,
    ) -> AsyncGenerator[tuple[str, dict[str, Any]], None]:
        """Run the agent loop for a user message.

        Yields events as tuples of (event_type, data):
        - ("thinking", {"status": "start"|"stop"}) - API call in progress
        - ("text", {"content": "..."}) - Text response from model
        - ("tool_use", {"id": "...", "name": "...", "input": {...}}) - Tool being called
        - ("tool_result", {"id": "...", "name": "...", "result": "...", "is_error": bool})
        - ("done", {"stop_reason": "..."}) - Agent finished

        Args:
            user_message: User's input message

        Yields:
            Event tuples
        """
        self.context.add_user_message(user_message)

        for iteration in range(self.settings.max_iterations):
            # Signal that we're waiting for API response
            yield ("thinking", {"status": "start"})

            # Send request to Claude
            try:
                response = self.client.messages.create(
                    model=self.settings.model,
                    max_tokens=self.settings.max_tokens,
                    system=self.context.system_prompt,
                    tools=self.tools.get_all_definitions(),
                    messages=self.context.to_api_messages(),
                )
            except anthropic.APIError as e:
                yield ("thinking", {"status": "stop"})
                yield ("error", {"message": f"API error: {str(e)}"})
                return

            yield ("thinking", {"status": "stop"})

            # Process response content blocks
            tool_uses: list[Any] = []
            assistant_content: list[dict[str, Any]] = []

            for block in response.content:
                if block.type == "text":
                    yield ("text", {"content": block.text})
                    assistant_content.append({
                        "type": "text",
                        "text": block.text,
                    })
                elif block.type == "tool_use":
                    tool_uses.append(block)
                    assistant_content.append({
                        "type": "tool_use",
                        "id": block.id,
                        "name": block.name,
                        "input": block.input,
                    })
                    yield ("tool_use", {
                        "id": block.id,
                        "name": block.name,
                        "input": block.input,
                    })

            # Add assistant message to context
            self.context.add_assistant_message(assistant_content)

            # Check if we're done
            if response.stop_reason == "end_turn":
                yield ("done", {"stop_reason": "end_turn"})
                return

            if response.stop_reason != "tool_use":
                yield ("done", {"stop_reason": response.stop_reason})
                return

            # Execute tools and collect results
            tool_results: list[dict[str, Any]] = []
            for tool_use in tool_uses:
                result = await self.tools.execute(
                    tool_use.name,
                    tool_use.input,
                )
                yield ("tool_result", {
                    "id": tool_use.id,
                    "name": tool_use.name,
                    "result": result.content,
                    "is_error": result.is_error,
                    "metadata": result.metadata,
                })
                tool_results.append({
                    "type": "tool_result",
                    "tool_use_id": tool_use.id,
                    "content": result.content,
                    "is_error": result.is_error,
                })

            # Add tool results to context
            self.context.add_tool_results(tool_results)

        # Max iterations reached
        yield ("done", {"stop_reason": "max_iterations"})

    def reset(self) -> None:
        """Reset conversation context."""
        self.context.clear()
