"""Theme definitions for Codepal UI."""

from dataclasses import dataclass


@dataclass
class Theme:
    """Color theme for UI elements."""

    name: str

    # Core colors
    primary: str = "blue"
    secondary: str = "green"
    accent: str = "cyan"
    error: str = "red"
    warning: str = "yellow"
    muted: str = "dim"

    # Syntax highlighting theme (for Rich Syntax/Markdown)
    code_theme: str = "monokai"

    # Symbols
    symbol_user: str = "❯"
    symbol_assistant: str = "⏺"
    symbol_result: str = "⎿"
    symbol_thinking: str = "✻"


# Predefined themes
THEMES: dict[str, Theme] = {
    "default": Theme(
        name="default",
        primary="blue",
        secondary="green",
        accent="cyan",
        code_theme="monokai",
    ),
    "dark": Theme(
        name="dark",
        primary="bright_blue",
        secondary="bright_green",
        accent="bright_cyan",
        code_theme="dracula",
    ),
    "light": Theme(
        name="light",
        primary="dark_blue",
        secondary="dark_green",
        accent="dark_cyan",
        code_theme="friendly",
    ),
    "minimal": Theme(
        name="minimal",
        primary="white",
        secondary="white",
        accent="white",
        code_theme="bw",
        symbol_user=">",
        symbol_assistant="*",
        symbol_result="-",
        symbol_thinking="~",
    ),
}


def get_theme(name: str) -> Theme:
    """Get theme by name, falling back to default."""
    return THEMES.get(name, THEMES["default"])
