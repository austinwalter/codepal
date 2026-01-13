"""Rich console utilities for Codepal."""

import time
from pathlib import Path
from typing import Any

from rich.console import Console, RenderableType
from rich.live import Live
from rich.markdown import Markdown
from rich.spinner import Spinner
from rich.text import Text

from codepal.ui.themes import Theme, get_theme

# Global console instance
console = Console()

# Global theme instance (lazy loaded)
_current_theme: Theme | None = None


def get_current_theme() -> Theme:
    """Get the current theme, loading from settings if needed."""
    global _current_theme
    if _current_theme is None:
        from codepal.config import get_settings

        settings = get_settings()
        _current_theme = get_theme(settings.theme)
    return _current_theme


def set_theme(theme: Theme | str) -> None:
    """Set the current theme."""
    global _current_theme
    if isinstance(theme, str):
        theme = get_theme(theme)
    _current_theme = theme


def print_welcome() -> None:
    """Print welcome message."""
    theme = get_current_theme()
    console.print()
    console.print(f"[bold {theme.primary}]Codepal[/bold {theme.primary}] [dim]v0.1.0[/dim]")
    console.print(f"[dim]cwd:[/dim] {Path.cwd()}")
    console.print()


def print_assistant_text(text: str) -> None:
    """Print assistant text response with markdown formatting."""
    theme = get_current_theme()
    console.print(f"[bold {theme.primary}]{theme.symbol_assistant}[/bold {theme.primary}] ", end="")
    try:
        md = Markdown(text, code_theme=theme.code_theme)
        console.print(md)
    except Exception:
        console.print(text)


def print_tool_use(name: str, tool_input: dict[str, Any]) -> None:
    """Print tool use information."""
    theme = get_current_theme()
    params = _format_tool_params(tool_input)
    console.print(f"[bold {theme.primary}]{theme.symbol_assistant}[/bold {theme.primary}] [bold]{name}[/bold]({params})")


def print_tool_result(
    name: str,
    result: str,
    is_error: bool = False,
    metadata: dict[str, Any] | None = None,
) -> None:
    """Print tool result with enhanced formatting."""
    theme = get_current_theme()

    if is_error:
        summary = _truncate(result, 100)
        console.print(f"  [{theme.error}]{theme.symbol_result}  Error: {summary}[/{theme.error}]")
        return

    # Show diff for Edit tool
    if name == "Edit" and metadata and "diff" in metadata:
        from codepal.ui.diff import render_diff

        console.print(f"  [{theme.muted}]{theme.symbol_result}  Edited {metadata.get('file_path', 'file')}[/{theme.muted}]")
        console.print(render_diff(metadata["diff"]))
        return

    # Tree view for Glob results
    if name == "Glob":
        from codepal.ui.tree import files_to_tree

        tree = files_to_tree(result)
        if tree:
            console.print(f"  [{theme.muted}]{theme.symbol_result}[/{theme.muted}]")
            console.print(tree)
            return

    # Default: count lines or summarize result
    lines = result.strip().split("\n")
    line_count = len(lines)

    if line_count > 3:
        console.print(f"  [{theme.muted}]{theme.symbol_result}  {line_count} lines[/{theme.muted}]")
    else:
        summary = _truncate(result, 80)
        console.print(f"  [{theme.muted}]{theme.symbol_result}  {summary}[/{theme.muted}]")


def print_error(message: str) -> None:
    """Print error message."""
    theme = get_current_theme()
    console.print(f"[bold {theme.error}]Error:[/bold {theme.error}] {message}")


def print_status(message: str) -> None:
    """Print status message."""
    theme = get_current_theme()
    console.print(f"[{theme.muted}]{message}[/{theme.muted}]")


def print_thinking(message: str = "Thinking...") -> None:
    """Print thinking indicator."""
    theme = get_current_theme()
    console.print(f"[{theme.warning}]{theme.symbol_thinking}[/{theme.warning}] [{theme.muted}]{message}[/{theme.muted}]")


def print_input_options() -> None:
    """Print input options/shortcuts below the prompt."""
    theme = get_current_theme()
    options = [
        ["/reset to clear", "/help for commands", "exit to quit"],
    ]

    col_width = 24
    for row in options:
        line = "  "
        for item in row:
            line += f"[{theme.muted}]{item:<{col_width}}[/{theme.muted}]"
        console.print(line)


def get_user_input() -> str:
    """Get input from user with styled prompt."""
    theme = get_current_theme()
    console.print()
    console.print(f"[{theme.muted}]" + "─" * 60 + f"[/{theme.muted}]")
    result = console.input(f"[bold {theme.secondary}]{theme.symbol_user}[/bold {theme.secondary}] ")
    console.print(f"[{theme.muted}]" + "─" * 60 + f"[/{theme.muted}]")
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
        theme = get_current_theme()
        elapsed = time.time() - self.start_time
        elapsed_str = f"{elapsed:.0f}s"

        result = Text()
        result.append(f"{theme.symbol_thinking} ", style=theme.warning)
        result.append(f"{self.text} ", style=theme.muted)
        result.append(f"({elapsed_str})", style=theme.muted)
        return result

    def __enter__(self) -> "ThinkingSpinner":
        self.start_time = time.time()
        self.live = Live(self, console=console, refresh_per_second=4, transient=True)
        self.live.__enter__()
        return self

    def __exit__(self, *args: Any) -> None:
        theme = get_current_theme()
        if self.live:
            self.live.__exit__(*args)
        # Print final elapsed time
        elapsed = time.time() - self.start_time
        console.print(f"[{theme.warning}]{theme.symbol_thinking}[/{theme.warning}] [{theme.muted}]{self.text} ({elapsed:.1f}s)[/{theme.muted}]")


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
    text = text.replace("\n", " ").strip()
    if len(text) > max_length:
        return text[: max_length - 3] + "..."
    return text
