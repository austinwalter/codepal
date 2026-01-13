"""Conversation context management for Claude Agent."""

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any


@dataclass
class Message:
    """A single message in the conversation."""

    role: str  # "user" or "assistant"
    content: str | list[dict[str, Any]]
    timestamp: datetime = field(default_factory=datetime.now)


@dataclass
class ConversationContext:
    """Manages conversation history and state."""

    messages: list[Message] = field(default_factory=list)
    system_prompt: str = ""

    def add_user_message(self, content: str) -> None:
        """Add a user message to the conversation.

        Args:
            content: Message text
        """
        self.messages.append(Message(role="user", content=content))

    def add_assistant_message(
        self, content: str | list[dict[str, Any]]
    ) -> None:
        """Add an assistant message to the conversation.

        Args:
            content: Message text or content blocks
        """
        self.messages.append(Message(role="assistant", content=content))

    def add_tool_results(
        self, results: list[dict[str, Any]]
    ) -> None:
        """Add tool results as a user message.

        Tool results are sent back to the model as a user message
        containing tool_result blocks.

        Args:
            results: List of tool result dicts with tool_use_id, content, and optional is_error
        """
        self.messages.append(Message(role="user", content=results))

    def to_api_messages(self) -> list[dict[str, Any]]:
        """Convert conversation to Anthropic API message format.

        Returns:
            List of message dicts with role and content
        """
        return [
            {"role": msg.role, "content": msg.content}
            for msg in self.messages
        ]

    def get_token_estimate(self) -> int:
        """Rough estimate of token count for context management.

        Returns:
            Approximate token count (chars / 4)
        """
        total_chars = 0
        for msg in self.messages:
            if isinstance(msg.content, str):
                total_chars += len(msg.content)
            else:
                # For content blocks, stringify
                total_chars += len(str(msg.content))
        return total_chars // 4

    def clear(self) -> None:
        """Clear all messages."""
        self.messages.clear()

    def __len__(self) -> int:
        return len(self.messages)
