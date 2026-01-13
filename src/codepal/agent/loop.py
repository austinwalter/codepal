"""ReAct agent loop implementation."""

import platform
import sys
from pathlib import Path
from typing import Any, AsyncGenerator

import anthropic

from codepal.agent.context import ConversationContext
from codepal.agent.prompts import build_system_prompt
from codepal.config import get_settings
from codepal.summarizer import auto_summarize_context, should_summarize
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
        - ("text_delta", {"content": "..."}) - Streaming text chunk
        - ("text", {"content": "..."}) - Complete text response (after streaming)
        - ("tool_use", {"id": "...", "name": "...", "input": {...}}) - Tool being called
        - ("tool_result", {"id": "...", "name": "...", "result": "...", "is_error": bool})
        - ("usage", {"input_tokens": ..., "output_tokens": ..., ...}) - Token usage
        - ("done", {"stop_reason": "..."}) - Agent finished

        Args:
            user_message: User's input message

        Yields:
            Event tuples
        """
        self.context.add_user_message(user_message)

        # Check if auto-summarization is needed
        if self.settings.auto_summarize and should_summarize(
            self.context, self.settings.summarize_threshold
        ):
            yield ("summarizing", {"status": "start"})
            was_summarized, summary = auto_summarize_context(
                self.context,
                self.client,
                keep_recent=self.settings.summarize_keep_recent,
            )
            yield ("summarizing", {"status": "done", "summarized": was_summarized})

        for iteration in range(self.settings.max_iterations):
            # Signal that we're waiting for API response
            yield ("thinking", {"status": "start"})

            # Build API parameters
            api_params: dict[str, Any] = {
                "model": self.settings.model,
                "max_tokens": self.settings.max_tokens,
                "system": self.context.system_prompt,
                "tools": self.tools.get_all_definitions(),
                "messages": self.context.to_api_messages(),
            }

            # Add extended thinking if enabled
            if self.settings.enable_thinking:
                api_params["thinking"] = {
                    "type": "enabled",
                    "budget_tokens": self.settings.thinking_budget,
                }

            # Send request to Claude with streaming
            try:
                with self.client.messages.stream(**api_params) as stream:
                    yield ("thinking", {"status": "stop"})

                    # Process streaming events
                    tool_uses: list[Any] = []
                    assistant_content: list[dict[str, Any]] = []
                    current_text = ""
                    current_tool_input = ""
                    current_tool_info: dict[str, Any] | None = None
                    current_thinking = ""
                    in_thinking_block = False

                    for event in stream:
                        if event.type == "content_block_start":
                            if event.content_block.type == "text":
                                current_text = ""
                            elif event.content_block.type == "tool_use":
                                current_tool_info = {
                                    "id": event.content_block.id,
                                    "name": event.content_block.name,
                                }
                                current_tool_input = ""
                            elif event.content_block.type == "thinking":
                                in_thinking_block = True
                                current_thinking = ""
                                yield ("thinking_start", {})

                        elif event.type == "content_block_delta":
                            if event.delta.type == "text_delta":
                                yield ("text_delta", {"content": event.delta.text})
                                current_text += event.delta.text
                            elif event.delta.type == "input_json_delta":
                                current_tool_input += event.delta.partial_json
                            elif event.delta.type == "thinking_delta":
                                yield ("thinking_delta", {"content": event.delta.thinking})
                                current_thinking += event.delta.thinking

                        elif event.type == "content_block_stop":
                            if in_thinking_block:
                                # Thinking block finished
                                yield ("thinking_done", {"content": current_thinking})
                                assistant_content.append({
                                    "type": "thinking",
                                    "thinking": current_thinking,
                                })
                                in_thinking_block = False
                                current_thinking = ""
                            elif current_text:
                                # Text block finished
                                yield ("text", {"content": current_text})
                                assistant_content.append({
                                    "type": "text",
                                    "text": current_text,
                                })
                                current_text = ""
                            elif current_tool_info:
                                # Tool use block finished - parse the accumulated JSON
                                import json
                                try:
                                    tool_input = json.loads(current_tool_input) if current_tool_input else {}
                                except json.JSONDecodeError:
                                    tool_input = {}

                                tool_use_data = {
                                    "id": current_tool_info["id"],
                                    "name": current_tool_info["name"],
                                    "input": tool_input,
                                }
                                tool_uses.append(type("ToolUse", (), tool_use_data)())
                                assistant_content.append({
                                    "type": "tool_use",
                                    **tool_use_data,
                                })
                                yield ("tool_use", tool_use_data)
                                current_tool_info = None
                                current_tool_input = ""

                    # Get final message for usage and stop_reason
                    response = stream.get_final_message()

            except anthropic.APIError as e:
                yield ("thinking", {"status": "stop"})
                yield ("error", {"message": f"API error: {str(e)}"})
                return

            # Track usage stats
            self.context.usage_stats.add(response.usage)
            current_cost = self.context.usage_stats.estimate_cost(self.settings.model)
            yield ("usage", {
                "input_tokens": response.usage.input_tokens,
                "output_tokens": response.usage.output_tokens,
                "total_tokens": response.usage.input_tokens + response.usage.output_tokens,
                "cumulative_tokens": self.context.usage_stats.total_tokens,
                "estimated_cost": current_cost,
            })

            # Check cost limit
            if self.settings.max_cost is not None and current_cost > self.settings.max_cost:
                yield ("error", {"message": f"Cost limit (${self.settings.max_cost:.4f}) exceeded: ${current_cost:.4f}"})
                yield ("done", {"stop_reason": "cost_limit"})
                return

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
                    dry_run=self.settings.dry_run,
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
