"""Session persistence for Codepal."""

import json
from dataclasses import asdict
from datetime import datetime
from pathlib import Path
from typing import Any

from codepal.agent.context import ConversationContext, Message, UsageStats


def get_sessions_dir() -> Path:
    """Get the sessions directory, creating if needed.

    Returns:
        Path to sessions directory
    """
    sessions_dir = Path.home() / ".local" / "share" / "codepal" / "sessions"
    sessions_dir.mkdir(parents=True, exist_ok=True)
    return sessions_dir


def generate_session_id() -> str:
    """Generate a unique session ID.

    Returns:
        Session ID string based on timestamp
    """
    return datetime.now().strftime("%Y%m%d_%H%M%S")


def save_session(
    context: ConversationContext,
    session_id: str | None = None,
    name: str | None = None,
    model: str = "",
) -> Path:
    """Save conversation context to a JSON file.

    Args:
        context: The conversation context to save
        session_id: Optional session ID (auto-generated if not provided)
        name: Optional human-readable name for the session
        model: Model used in the session

    Returns:
        Path to the saved session file
    """
    if session_id is None:
        session_id = generate_session_id()

    sessions_dir = get_sessions_dir()
    session_file = sessions_dir / f"{session_id}.json"

    # Convert messages to serializable format
    messages_data = []
    for msg in context.messages:
        messages_data.append({
            "role": msg.role,
            "content": msg.content,
            "timestamp": msg.timestamp.isoformat(),
        })

    session_data = {
        "id": session_id,
        "name": name or f"Session {session_id}",
        "created_at": datetime.now().isoformat(),
        "model": model,
        "system_prompt": context.system_prompt,
        "messages": messages_data,
        "usage": asdict(context.usage_stats),
    }

    with open(session_file, "w") as f:
        json.dump(session_data, f, indent=2)

    return session_file


def load_session(session_id: str) -> tuple[ConversationContext, dict[str, Any]]:
    """Load a conversation context from a JSON file.

    Args:
        session_id: The session ID to load

    Returns:
        Tuple of (ConversationContext, metadata dict)

    Raises:
        FileNotFoundError: If session doesn't exist
    """
    sessions_dir = get_sessions_dir()
    session_file = sessions_dir / f"{session_id}.json"

    with open(session_file) as f:
        data = json.load(f)

    context = ConversationContext()
    context.system_prompt = data.get("system_prompt", "")

    # Restore messages
    for msg_data in data.get("messages", []):
        msg = Message(
            role=msg_data["role"],
            content=msg_data["content"],
            timestamp=datetime.fromisoformat(msg_data["timestamp"]),
        )
        context.messages.append(msg)

    # Restore usage stats
    if "usage" in data and data["usage"]:
        context.usage_stats = UsageStats(**data["usage"])

    metadata = {
        "id": data.get("id"),
        "name": data.get("name"),
        "created_at": data.get("created_at"),
        "model": data.get("model"),
    }

    return context, metadata


def list_sessions() -> list[dict[str, Any]]:
    """List all saved sessions.

    Returns:
        List of session metadata dicts sorted by creation date (newest first)
    """
    sessions_dir = get_sessions_dir()
    sessions = []

    for session_file in sessions_dir.glob("*.json"):
        try:
            with open(session_file) as f:
                data = json.load(f)
            sessions.append({
                "id": data.get("id", session_file.stem),
                "name": data.get("name", "Unnamed"),
                "created_at": data.get("created_at"),
                "model": data.get("model"),
                "message_count": len(data.get("messages", [])),
            })
        except Exception:
            continue

    # Sort by creation date, newest first
    sessions.sort(key=lambda s: s.get("created_at", ""), reverse=True)
    return sessions


def delete_session(session_id: str) -> bool:
    """Delete a saved session.

    Args:
        session_id: The session ID to delete

    Returns:
        True if deleted, False if not found
    """
    sessions_dir = get_sessions_dir()
    session_file = sessions_dir / f"{session_id}.json"

    if session_file.exists():
        session_file.unlink()
        return True
    return False


def get_latest_session_id() -> str | None:
    """Get the ID of the most recent session.

    Returns:
        Session ID or None if no sessions exist
    """
    sessions = list_sessions()
    return sessions[0]["id"] if sessions else None


def _format_content_for_export(content: str | list) -> str:
    """Format message content for export.

    Args:
        content: Message content (string or list of blocks)

    Returns:
        Formatted string
    """
    if isinstance(content, str):
        return content

    parts = []
    for block in content:
        if isinstance(block, dict):
            if block.get("type") == "text":
                parts.append(block.get("text", ""))
            elif block.get("type") == "tool_use":
                parts.append(f"\n**Tool: {block.get('name', 'unknown')}**\n```\n{block.get('input', {})}\n```")
            elif block.get("type") == "tool_result":
                result = block.get("content", "")
                is_error = block.get("is_error", False)
                prefix = "Error" if is_error else "Result"
                parts.append(f"\n**{prefix}:**\n```\n{result}\n```")
    return "\n".join(parts)


def export_to_markdown(
    context: ConversationContext,
    filepath: Path | None = None,
) -> Path:
    """Export conversation as markdown file.

    Args:
        context: The conversation context to export
        filepath: Optional output path (auto-generated if not provided)

    Returns:
        Path to the exported file
    """
    if filepath is None:
        filepath = Path.cwd() / f"conversation_{datetime.now():%Y%m%d_%H%M%S}.md"

    lines = ["# Conversation Export\n"]
    lines.append(f"*Exported: {datetime.now():%Y-%m-%d %H:%M:%S}*\n")
    lines.append("---\n")

    for msg in context.messages:
        role = "**User:**" if msg.role == "user" else "**Assistant:**"
        content = _format_content_for_export(msg.content)
        lines.append(f"{role}\n\n{content}\n")
        lines.append("---\n")

    filepath.write_text("\n".join(lines))
    return filepath


def export_to_json(
    context: ConversationContext,
    filepath: Path | None = None,
) -> Path:
    """Export conversation as JSON file.

    Args:
        context: The conversation context to export
        filepath: Optional output path (auto-generated if not provided)

    Returns:
        Path to the exported file
    """
    if filepath is None:
        filepath = Path.cwd() / f"conversation_{datetime.now():%Y%m%d_%H%M%S}.json"

    # Convert messages to serializable format
    messages_data = []
    for msg in context.messages:
        messages_data.append({
            "role": msg.role,
            "content": msg.content,
            "timestamp": msg.timestamp.isoformat(),
        })

    export_data = {
        "exported_at": datetime.now().isoformat(),
        "system_prompt": context.system_prompt,
        "messages": messages_data,
        "usage": asdict(context.usage_stats),
    }

    with open(filepath, "w") as f:
        json.dump(export_data, f, indent=2)

    return filepath
