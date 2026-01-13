"""Progress indicators for long-running operations."""

import time
from typing import Any

from rich.console import RenderableType
from rich.live import Live
from rich.text import Text

from codepal.ui.console import console, get_current_theme


class BashProgressSpinner:
    """A spinner that shows progress for bash commands with timeouts."""

    def __init__(self, command: str, timeout_ms: int):
        """Initialize the progress spinner.

        Args:
            command: The bash command being executed
            timeout_ms: Timeout in milliseconds
        """
        self.command = self._truncate_command(command, 40)
        self.timeout_sec = timeout_ms / 1000
        self.start_time = time.time()
        self.live: Live | None = None

    def _truncate_command(self, command: str, max_length: int) -> str:
        """Truncate command for display."""
        command = command.replace("\n", " ").strip()
        if len(command) > max_length:
            return command[: max_length - 3] + "..."
        return command

    def __rich__(self) -> RenderableType:
        """Render the progress with elapsed time and percentage."""
        theme = get_current_theme()
        elapsed = time.time() - self.start_time
        pct = min(100, (elapsed / self.timeout_sec) * 100)

        result = Text()
        result.append(f"{theme.symbol_thinking} ", style=theme.warning)
        result.append(f"$ {self.command} ", style=theme.muted)
        result.append(f"({elapsed:.0f}s / {self.timeout_sec:.0f}s) ", style=theme.muted)
        result.append(f"[{pct:.0f}%]", style=theme.accent)
        return result

    def __enter__(self) -> "BashProgressSpinner":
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
        console.print(
            f"[{theme.warning}]{theme.symbol_thinking}[/{theme.warning}] "
            f"[{theme.muted}]$ {self.command} ({elapsed:.1f}s)[/{theme.muted}]"
        )


def create_bash_progress(command: str, timeout_ms: int) -> BashProgressSpinner:
    """Create a progress spinner for bash commands.

    Args:
        command: The bash command being executed
        timeout_ms: Timeout in milliseconds

    Returns:
        BashProgressSpinner context manager
    """
    return BashProgressSpinner(command, timeout_ms)
