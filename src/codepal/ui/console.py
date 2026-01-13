"""Rich console utilities for Claude Agent."""

import json
from pathlib import Path
from typing import Any

from rich.console import Console
from rich.markdown import Markdown
from rich.panel import Panel
from rich.syntax import Syntax
from rich.text import Text

# Global console instance
console = Console()


def print_welcome() -> None:
    """Print welcome message."""
    console.print()
    console.print("[bold blue]Claude Agent[/bold blue] - AI-powered coding assistant")
    console.print(f"[dim]Working directory:[/dim] {Path.cwd()}")
    console.print("[dim]Type 'exit' or 'quit' to end session, Ctrl+C to interrupt[/dim]")
    console.print()


def print_assistant_text(text: str) -> None:
    """Print assistant text response with markdown formatting.

    Args:
        text: Text to display (may contain markdown)
    """
    try:
        md = Markdown(text)
        console.print(md)
    except Exception:
        # Fallback to plain text
        console.print(text)


def print_tool_use(name: str, tool_input: dict[str, Any]) -> None:
    """Print tool use information.

    Args:
        name: Tool name
        tool_input: Tool input parameters
    """
    # Format input for display
    try:
        # Pretty print JSON, but truncate long values
        formatted_input = _format_tool_input(tool_input)
        input_display = json.dumps(formatted_input, indent=2)
    except Exception:
        input_display = str(tool_input)

    # Truncate if too long
    max_length = 500
    if len(input_display) > max_length:
        input_display = input_display[:max_length] + "\n..."

    console.print(Panel(
        f"[bold]{name}[/bold]\n[dim]{input_display}[/dim]",
        title="[blue]Tool Call[/blue]",
        border_style="blue",
        expand=False,
    ))


def print_tool_result(
    name: str,
    result: str,
    is_error: bool = False,
) -> None:
    """Print tool result.

    Args:
        name: Tool name
        result: Result content
        is_error: Whether this is an error result
    """
    style = "red" if is_error else "green"
    title_text = f"[{style}]{'Error' if is_error else 'Result'}: {name}[/{style}]"

    # Truncate long results
    max_length = 1000
    display_result = result
    if len(result) > max_length:
        display_result = result[:max_length] + "\n... (truncated)"

    console.print(Panel(
        display_result,
        title=title_text,
        border_style=style,
        expand=False,
    ))


def print_error(message: str) -> None:
    """Print error message.

    Args:
        message: Error message
    """
    console.print(f"[bold red]Error:[/bold red] {message}")


def print_status(message: str) -> None:
    """Print status message.

    Args:
        message: Status message
    """
    console.print(f"[dim]{message}[/dim]")


def get_user_input(prompt: str = "You: ") -> str:
    """Get input from user.

    Args:
        prompt: Input prompt

    Returns:
        User input string
    """
    return console.input(f"[bold cyan]{prompt}[/bold cyan]")


def _format_tool_input(tool_input: dict[str, Any]) -> dict[str, Any]:
    """Format tool input for display, truncating long values.

    Args:
        tool_input: Original tool input

    Returns:
        Formatted input with truncated values
    """
    result = {}
    max_value_length = 100

    for key, value in tool_input.items():
        if isinstance(value, str) and len(value) > max_value_length:
            result[key] = value[:max_value_length] + "..."
        else:
            result[key] = value

    return result
