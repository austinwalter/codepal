"""Rich console utilities for Codepal."""

import time
from pathlib import Path
from typing import Any

from rich.console import Console, RenderableType
from rich.live import Live
from rich.markdown import Markdown
from rich.spinner import Spinner
from rich.text import Text

# Global console instance
console = Console()

# UI symbols
SYMBOL_USER = "❯"
SYMBOL_ASSISTANT = "⏺"
SYMBOL_RESULT = "⎿"
SYMBOL_THINKING = "✻"


def print_welcome() -> None:
    """Print welcome message."""
    console.print()
    console.print(f"[bold blue]Codepal[/bold blue] [dim]v0.1.0[/dim]")
    console.print(f"[dim]cwd:[/dim] {Path.cwd()}")
    console.print()


def print_assistant_text(text: str) -> None:
    """Print assistant text response with markdown formatting."""
    # Print with assistant symbol
    console.print(f"[bold blue]{SYMBOL_ASSISTANT}[/bold blue] ", end="")
    try:
        md = Markdown(text)
        console.print(md)
    except Exception:
        console.print(text)


def print_tool_use(name: str, tool_input: dict[str, Any]) -> None:
    """Print tool use information."""
    # Format: ⏺ ToolName(key=value, ...)
    params = _format_tool_params(tool_input)
    console.print(f"[bold blue]{SYMBOL_ASSISTANT}[/bold blue] [bold]{name}[/bold]({params})")


def print_tool_result(
    name: str,
    result: str,
    is_error: bool = False,
) -> None:
    """Print tool result."""
    # Count lines or summarize result
    lines = result.strip().split('\n')
    line_count = len(lines)

    if is_error:
        summary = _truncate(result, 100)
        console.print(f"  [red]{SYMBOL_RESULT}  Error: {summary}[/red]")
    else:
        # Show summary like "Read 80 lines" or truncated content
        if line_count > 3:
            console.print(f"  [dim]{SYMBOL_RESULT}  {line_count} lines[/dim]")
        else:
            summary = _truncate(result, 80)
            console.print(f"  [dim]{SYMBOL_RESULT}  {summary}[/dim]")


def print_error(message: str) -> None:
    """Print error message."""
    console.print(f"[bold red]Error:[/bold red] {message}")


def print_status(message: str) -> None:
    """Print status message."""
    console.print(f"[dim]{message}[/dim]")


def print_thinking(message: str = "Thinking...") -> None:
    """Print thinking indicator."""
    console.print(f"[yellow]{SYMBOL_THINKING}[/yellow] [dim]{message}[/dim]")


def print_input_options() -> None:
    """Print input options/shortcuts below the prompt."""
    options = [
        ["/reset to clear", "/help for commands", "exit to quit"],
    ]

    col_width = 24
    for row in options:
        line = "  "
        for item in row:
            line += f"[dim]{item:<{col_width}}[/dim]"
        console.print(line)


def get_user_input() -> str:
    """Get input from user with styled prompt."""
    console.print()
    console.print("[dim]" + "─" * 60 + "[/dim]")
    result = console.input(f"[bold green]{SYMBOL_USER}[/bold green] ")
    console.print("[dim]" + "─" * 60 + "[/dim]")
    return result


class ThinkingSpinner:
    """A spinner that shows elapsed time."""

    def __init__(self, text: str = "Thinking..."):
        self.text = text
        self.start_time = time.time()
        self.spinner = Spinner("dots")
        self.live: Live | None = None

    def __rich__(self) -> RenderableType:
        """Render the spinner with elapsed time."""
        elapsed = time.time() - self.start_time
        elapsed_str = f"{elapsed:.0f}s"

        result = Text()
        result.append(f"{SYMBOL_THINKING} ", style="yellow")
        result.append(f"{self.text} ", style="dim")
        result.append(f"({elapsed_str})", style="dim")
        return result

    def __enter__(self) -> "ThinkingSpinner":
        self.start_time = time.time()
        self.live = Live(self, console=console, refresh_per_second=4, transient=True)
        self.live.__enter__()
        return self

    def __exit__(self, *args: Any) -> None:
        if self.live:
            self.live.__exit__(*args)
        # Print final elapsed time
        elapsed = time.time() - self.start_time
        console.print(f"[yellow]{SYMBOL_THINKING}[/yellow] [dim]{self.text} ({elapsed:.1f}s)[/dim]")


def create_spinner(text: str = "Working...") -> ThinkingSpinner:
    """Create a thinking spinner with elapsed time."""
    return ThinkingSpinner(text)


def _format_tool_params(tool_input: dict[str, Any]) -> str:
    """Format tool input as compact parameter string."""
    parts = []
    for key, value in tool_input.items():
        if isinstance(value, str):
            # Truncate long strings
            display_value = _truncate(value, 40)
            parts.append(f'{key}="{display_value}"')
        elif isinstance(value, bool):
            parts.append(f"{key}={str(value).lower()}")
        elif isinstance(value, (int, float)):
            parts.append(f"{key}={value}")
        else:
            parts.append(f"{key}=...")
    return ", ".join(parts)


def _truncate(text: str, max_length: int) -> str:
    """Truncate text with ellipsis."""
    # Replace newlines with spaces for single-line display
    text = text.replace('\n', ' ').strip()
    if len(text) > max_length:
        return text[:max_length - 3] + "..."
    return text
