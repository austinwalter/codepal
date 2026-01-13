"""Conversation context management for Claude Agent."""

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any


# Pricing per 1M tokens (as of 2025)
MODEL_PRICING: dict[str, dict[str, float]] = {
    "claude-sonnet-4-5-20250929": {"input": 3.0, "output": 15.0},
    "claude-opus-4-5-20251101": {"input": 15.0, "output": 75.0},
    "claude-haiku-3-5-20241022": {"input": 0.25, "output": 1.25},
}


@dataclass
class UsageStats:
    """Track API usage statistics."""

    input_tokens: int = 0
    output_tokens: int = 0
    cache_read_tokens: int = 0
    cache_creation_tokens: int = 0

    def add(self, usage: Any) -> None:
        """Add usage from an API response.

        Args:
            usage: Usage object from API response
        """
        self.input_tokens += getattr(usage, "input_tokens", 0)
        self.output_tokens += getattr(usage, "output_tokens", 0)
        self.cache_read_tokens += getattr(usage, "cache_read_input_tokens", 0)
        self.cache_creation_tokens += getattr(usage, "cache_creation_input_tokens", 0)

    @property
    def total_tokens(self) -> int:
        """Total tokens used."""
        return self.input_tokens + self.output_tokens

    def estimate_cost(self, model: str) -> float:
        """Estimate cost in USD based on model pricing.

        Args:
            model: Model name

        Returns:
            Estimated cost in USD
        """
        prices = MODEL_PRICING.get(model, MODEL_PRICING["claude-sonnet-4-5-20250929"])
        input_cost = (self.input_tokens / 1_000_000) * prices["input"]
        output_cost = (self.output_tokens / 1_000_000) * prices["output"]
        return input_cost + output_cost

    def reset(self) -> None:
        """Reset all counters."""
        self.input_tokens = 0
        self.output_tokens = 0
        self.cache_read_tokens = 0
        self.cache_creation_tokens = 0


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
    usage_stats: UsageStats = field(default_factory=UsageStats)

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
        """Clear all messages and reset usage stats."""
        self.messages.clear()
        self.usage_stats.reset()

    def __len__(self) -> int:
        return len(self.messages)
