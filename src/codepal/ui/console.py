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
    """Print shortcuts help - Claude Code style."""
    theme = get_current_theme()

    console.print()
    console.print(f"  [bold {theme.muted}]Shortcuts[/bold {theme.muted}]")
    console.print()
    console.print(f"    [dim]ctrl+c[/dim]   [{theme.muted}]Interrupt generation[/{theme.muted}]")
    console.print(f"    [dim]ctrl+d[/dim]   [{theme.muted}]Exit[/{theme.muted}]")
    console.print(f"    [dim]↑ ↓[/dim]      [{theme.muted}]Cycle through history[/{theme.muted}]")
    console.print()
    console.print(f"  [bold {theme.muted}]Commands[/bold {theme.muted}]")
    console.print()
    console.print(f"    [dim]/help[/dim]      [{theme.muted}]Show help[/{theme.muted}]")
    console.print(f"    [dim]/reset[/dim]     [{theme.muted}]Clear conversation[/{theme.muted}]")
    console.print(f"    [dim]/save[/dim]      [{theme.muted}]Save session[/{theme.muted}]")
    console.print(f"    [dim]/load[/dim]      [{theme.muted}]Load session[/{theme.muted}]")
    console.print(f"    [dim]/sessions[/dim]  [{theme.muted}]List sessions[/{theme.muted}]")
    console.print(f"    [dim]/export[/dim]    [{theme.muted}]Export conversation[/{theme.muted}]")
    console.print(f"    [dim]exit[/dim]       [{theme.muted}]Exit codepal[/{theme.muted}]")
    console.print()


async def get_user_input_async() -> str:
    """Get input from user with styled prompt and hint below (async version)."""
    from prompt_toolkit import PromptSession
    from prompt_toolkit.styles import Style

    theme = get_current_theme()
    console.print()

    session = PromptSession()

    # Style matching Rich's "dim" - gray text, no background, no reverse
    style = Style.from_dict({
        "bottom-toolbar": "noreverse #666666",
    })

    result = await session.prompt_async(
        f"{theme.symbol_user} ",
        bottom_toolbar="? for shortcuts",
        style=style,
    )
    return result


def get_user_input() -> str:
    """Get input from user with styled prompt (sync fallback)."""
    theme = get_current_theme()
    console.print()
    return console.input(f"[bold {theme.secondary}]{theme.symbol_user}[/bold {theme.secondary}] ")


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


def print_usage(usage: dict[str, Any]) -> None:
    """Print token usage summary.

    Args:
        usage: Dict with input_tokens, output_tokens, estimated_cost, etc.
    """
    theme = get_current_theme()
    tokens = usage.get("total_tokens", 0)
    cost = usage.get("estimated_cost", 0)
    console.print(f"[{theme.muted}]◈ {tokens:,} tokens (~${cost:.4f})[/{theme.muted}]")


class StreamingTextDisplay:
    """Display streaming text with live updates."""

    def __init__(self) -> None:
        self.text = ""
        self.live: Live | None = None
        self.started = False

    def start(self) -> None:
        """Start the live display."""
        if not self.started:
            self.live = Live(Text(""), console=console, refresh_per_second=10, transient=True)
            self.live.__enter__()
            self.started = True

    def append(self, delta: str) -> None:
        """Append text delta and update display.

        Args:
            delta: Text chunk to append
        """
        if not self.started:
            self.start()

        self.text += delta
        if self.live:
            theme = get_current_theme()
            display = Text()
            display.append(f"{theme.symbol_assistant} ", style=f"bold {theme.primary}")
            display.append(self.text)
            self.live.update(display)

    def finish(self) -> None:
        """Finish streaming and print final formatted text."""
        if self.live:
            self.live.__exit__(None, None, None)
            self.live = None
        if self.text:
            print_assistant_text(self.text)
        self.started = False

    def __enter__(self) -> "StreamingTextDisplay":
        return self

    def __exit__(self, *args: Any) -> None:
        self.finish()


def create_streaming_display() -> StreamingTextDisplay:
    """Create a streaming text display."""
    return StreamingTextDisplay()


class ThinkingDisplay:
    """Display extended thinking output."""

    def __init__(self) -> None:
        self.thinking_text = ""
        self.live: Live | None = None
        self.started = False

    def start(self) -> None:
        """Start the thinking display."""
        if not self.started:
            theme = get_current_theme()
            self.live = Live(
                Text(f"{theme.symbol_thinking} Thinking...", style=theme.muted),
                console=console,
                refresh_per_second=4,
                transient=True,
            )
            self.live.__enter__()
            self.started = True

    def append(self, delta: str) -> None:
        """Append thinking text delta.

        Args:
            delta: Text chunk to append
        """
        if not self.started:
            self.start()

        self.thinking_text += delta
        if self.live:
            theme = get_current_theme()
            display = Text()
            display.append(f"{theme.symbol_thinking} ", style=theme.warning)
            # Show last 200 chars of thinking
            preview = self.thinking_text[-200:] if len(self.thinking_text) > 200 else self.thinking_text
            if len(self.thinking_text) > 200:
                preview = "..." + preview
            display.append(preview, style=theme.muted)
            self.live.update(display)

    def finish(self) -> None:
        """Finish thinking display and show summary."""
        if self.live:
            self.live.__exit__(None, None, None)
            self.live = None
        if self.thinking_text:
            theme = get_current_theme()
            word_count = len(self.thinking_text.split())
            console.print(f"[{theme.muted}]{theme.symbol_thinking} Thought for {word_count} words[/{theme.muted}]")
        self.started = False

    def __enter__(self) -> "ThinkingDisplay":
        return self

    def __exit__(self, *args: Any) -> None:
        self.finish()


def create_thinking_display() -> ThinkingDisplay:
    """Create a thinking display."""
    return ThinkingDisplay()


def print_sessions_list(sessions: list[dict[str, Any]]) -> None:
    """Print list of saved sessions.

    Args:
        sessions: List of session metadata dicts
    """
    theme = get_current_theme()
    console.print(f"\n[bold {theme.primary}]Saved Sessions[/bold {theme.primary}]\n")

    if not sessions:
        console.print(f"  [{theme.muted}]No saved sessions[/{theme.muted}]")
        console.print()
        return

    for session in sessions[:10]:  # Show last 10
        created = session.get("created_at", "")[:10]  # Just the date
        name = session.get("name", "Unnamed")
        msg_count = session.get("message_count", 0)
        session_id = session.get("id", "")

        console.print(f"  [{theme.accent}]{session_id}[/{theme.accent}] - {name}")
        console.print(f"    [{theme.muted}]{created} | {msg_count} messages[/{theme.muted}]")

    if len(sessions) > 10:
        console.print(f"\n  [{theme.muted}]... and {len(sessions) - 10} more[/{theme.muted}]")
    console.print()


def print_help(topic: str | None = None) -> None:
    """Print help information.

    Args:
        topic: Optional topic (tools, commands, or None for general)
    """
    if topic == "tools":
        print_help_tools()
    elif topic == "commands":
        print_help_commands()
    else:
        print_help_general()


def print_help_general() -> None:
    """Print general help information."""
    theme = get_current_theme()
    console.print(f"\n[bold {theme.primary}]Codepal Help[/bold {theme.primary}]\n")

    console.print(f"[bold]Usage:[/bold]")
    console.print(f"  codepal                     Interactive mode")
    console.print(f"  codepal \"prompt\"            Start with a prompt")
    console.print(f"  codepal -p \"prompt\"         Print response and exit")
    console.print(f"  echo \"prompt\" | codepal     Pipe input")
    console.print()

    console.print(f"[bold]Topics:[/bold]")
    console.print(f"  [{theme.accent}]/help commands[/{theme.accent}]   Available session commands")
    console.print(f"  [{theme.accent}]/help tools[/{theme.accent}]      Available tools")
    console.print()

    console.print(f"[bold]Options:[/bold]")
    console.print(f"  --model <name>       Model to use (sonnet, opus, haiku)")
    console.print(f"  --thinking           Enable extended thinking")
    console.print(f"  --json               Output as JSON")
    console.print(f"  --max-cost <usd>     Stop when cost exceeds limit")
    console.print(f"  --context <file>     Include file in context")
    console.print(f"  --dry-run            Preview without executing")
    console.print(f"  --continue           Resume last session")
    console.print()


def print_help_commands() -> None:
    """Print available session commands."""
    theme = get_current_theme()
    console.print(f"\n[bold {theme.primary}]Session Commands[/bold {theme.primary}]\n")

    commands = [
        ("/help [topic]", "Show help (topics: tools, commands)"),
        ("/save [name]", "Save current session"),
        ("/load <id>", "Load a saved session"),
        ("/sessions", "List all saved sessions"),
        ("/export [format]", "Export conversation (markdown, json)"),
        ("/reset", "Clear conversation history"),
        ("exit", "Exit the program"),
    ]

    for cmd, desc in commands:
        console.print(f"  [{theme.accent}]{cmd:<18}[/{theme.accent}] {desc}")
    console.print()


def print_help_tools() -> None:
    """Print available tools."""
    theme = get_current_theme()
    console.print(f"\n[bold {theme.primary}]Available Tools[/bold {theme.primary}]\n")

    tools = [
        ("Read", "Read file contents", "Read(file_path=\"src/main.py\")"),
        ("Write", "Create or replace files", "Write(file_path=\"new.py\", content=\"...\")"),
        ("Edit", "Edit files with search/replace", "Edit(file_path=\"...\", old_string=\"...\", new_string=\"...\")"),
        ("Glob", "Find files by pattern", "Glob(pattern=\"**/*.py\")"),
        ("Grep", "Search file contents", "Grep(pattern=\"TODO\", path=\"src/\")"),
        ("Bash", "Execute shell commands", "Bash(command=\"ls -la\")"),
    ]

    for name, desc, example in tools:
        console.print(f"  [bold {theme.accent}]{name}[/bold {theme.accent}]")
        console.print(f"    {desc}")
        console.print(f"    [{theme.muted}]{example}[/{theme.muted}]")
        console.print()
