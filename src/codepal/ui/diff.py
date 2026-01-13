"""Diff rendering utilities for Codepal."""

from rich.panel import Panel
from rich.text import Text


def render_diff(diff_text: str, title: str | None = None) -> Panel:
    """Render a unified diff with syntax highlighting.

    Args:
        diff_text: Unified diff text
        title: Optional title for the panel

    Returns:
        Rich Panel with colored diff
    """
    styled = Text()

    for line in diff_text.splitlines():
        if line.startswith("+++") or line.startswith("---"):
            styled.append(line + "\n", style="bold")
        elif line.startswith("@@"):
            styled.append(line + "\n", style="cyan")
        elif line.startswith("+"):
            styled.append(line + "\n", style="green")
        elif line.startswith("-"):
            styled.append(line + "\n", style="red")
        else:
            styled.append(line + "\n")

    return Panel(styled, title=title, border_style="dim", padding=(0, 1))
