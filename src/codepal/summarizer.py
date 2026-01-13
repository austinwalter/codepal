"""Auto-summarization for long conversations."""

from __future__ import annotations

from typing import TYPE_CHECKING

import anthropic

if TYPE_CHECKING:
    from codepal.agent.context import ConversationContext, Message


SUMMARIZE_PROMPT = """Summarize the following conversation between a user and an AI coding assistant.
Focus on:
1. Key tasks/requests made by the user
2. Important decisions and solutions implemented
3. Code files that were modified or created
4. Any unresolved issues or pending work

Keep the summary concise (under 500 words) but include specific details like file names, function names, and key code changes.

Conversation to summarize:
{conversation}

Summary:"""


def estimate_tokens(text: str) -> int:
    """Estimate token count for text.

    Uses a rough estimate of ~4 characters per token for English text.

    Args:
        text: Text to estimate

    Returns:
        Estimated token count
    """
    return len(text) // 4


def should_summarize(context: "ConversationContext", threshold: int = 50000) -> bool:
    """Check if context should be summarized.

    Args:
        context: The conversation context
        threshold: Token threshold to trigger summarization

    Returns:
        True if summarization should happen
    """
    # Estimate tokens from message content
    total_chars = sum(
        len(str(msg.content)) for msg in context.messages
    )
    estimated_tokens = total_chars // 4

    return estimated_tokens > threshold


def format_messages_for_summary(messages: list["Message"]) -> str:
    """Format messages for summarization.

    Args:
        messages: List of messages to format

    Returns:
        Formatted conversation string
    """
    lines = []
    for msg in messages:
        role = "User" if msg.role == "user" else "Assistant"
        content = msg.content

        # Handle content blocks (list format)
        if isinstance(content, list):
            text_parts = []
            for block in content:
                if isinstance(block, dict):
                    if block.get("type") == "text":
                        text_parts.append(block.get("text", ""))
                    elif block.get("type") == "tool_use":
                        text_parts.append(f"[Tool: {block.get('name', 'unknown')}]")
                    elif block.get("type") == "tool_result":
                        result = block.get("content", "")
                        if len(result) > 200:
                            result = result[:200] + "..."
                        text_parts.append(f"[Result: {result}]")
            content = " ".join(text_parts)

        # Truncate very long messages
        if len(str(content)) > 1000:
            content = str(content)[:1000] + "..."

        lines.append(f"{role}: {content}")

    return "\n\n".join(lines)


def summarize_messages(
    messages: list["Message"],
    client: anthropic.Anthropic,
    model: str = "claude-haiku-3-5-20241022",
) -> str:
    """Summarize a list of messages using a fast model.

    Args:
        messages: Messages to summarize
        client: Anthropic client
        model: Model to use for summarization (default: Haiku for speed/cost)

    Returns:
        Summary text
    """
    conversation = format_messages_for_summary(messages)
    prompt = SUMMARIZE_PROMPT.format(conversation=conversation)

    response = client.messages.create(
        model=model,
        max_tokens=1024,
        messages=[{"role": "user", "content": prompt}],
    )

    # Extract text from response
    summary = ""
    for block in response.content:
        if hasattr(block, "text"):
            summary += block.text

    return summary.strip()


def auto_summarize_context(
    context: "ConversationContext",
    client: anthropic.Anthropic,
    keep_recent: int = 4,
    model: str = "claude-haiku-3-5-20241022",
) -> tuple[bool, str | None]:
    """Automatically summarize old messages in context.

    Keeps the most recent messages and replaces older ones with a summary.

    Args:
        context: The conversation context to summarize
        client: Anthropic client
        keep_recent: Number of recent message pairs to keep
        model: Model to use for summarization

    Returns:
        Tuple of (was_summarized, summary_text)
    """
    # Import Message at runtime to avoid circular import
    from codepal.agent.context import Message

    # Need at least some messages beyond what we keep
    min_messages = keep_recent * 2 + 4  # Keep recent + some to summarize
    if len(context.messages) < min_messages:
        return False, None

    # Split messages: older ones to summarize, recent ones to keep
    messages_to_summarize = context.messages[:-keep_recent * 2]
    messages_to_keep = context.messages[-keep_recent * 2:]

    # Generate summary
    summary = summarize_messages(messages_to_summarize, client, model)

    # Replace old messages with summary message
    summary_message = Message(
        role="user",
        content=f"[Previous conversation summary]\n\n{summary}\n\n[End of summary - conversation continues below]",
    )

    # Update context
    context.messages = [summary_message] + messages_to_keep

    return True, summary
