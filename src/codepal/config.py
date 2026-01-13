"""Configuration management for Codepal."""

import json
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


CONFIG_DIR = Path.home() / ".codepal"
CONFIG_FILE = CONFIG_DIR / "config.json"


def load_config() -> dict:
    """Load config from ~/.codepal/config.json."""
    if CONFIG_FILE.exists():
        return json.loads(CONFIG_FILE.read_text())
    return {}


def save_config(config: dict) -> None:
    """Save config to ~/.codepal/config.json."""
    CONFIG_DIR.mkdir(parents=True, exist_ok=True)
    CONFIG_FILE.write_text(json.dumps(config, indent=2) + "\n")


def get_api_key() -> str | None:
    """Get API key from config file or environment."""
    import os
    # Environment variable takes precedence
    if api_key := os.environ.get("ANTHROPIC_API_KEY"):
        return api_key
    # Then check config file
    config = load_config()
    return config.get("apiKey")


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    anthropic_api_key: str = Field(default_factory=lambda: get_api_key() or "")
    model: str = Field(default="claude-sonnet-4-5-20250929")
    max_tokens: int = Field(default=8096)
    max_iterations: int = Field(default=20)
    bash_timeout_ms: int = Field(default=120000)  # 2 minutes

    # UI Settings
    theme: str = Field(default="default")

    # Extended thinking
    enable_thinking: bool = Field(default=False)
    thinking_budget: int = Field(default=10000)

    # Session persistence
    auto_save_sessions: bool = Field(default=True)

    # Auto-summarization
    auto_summarize: bool = Field(default=True)
    summarize_threshold: int = Field(default=50000)
    summarize_keep_recent: int = Field(default=4)

    # Cost management
    max_cost: float | None = Field(default=None)

    # Dry run mode
    dry_run: bool = Field(default=False)

    model_config = SettingsConfigDict(
        env_prefix="CODEPAL_",
        extra="ignore",
    )


def get_settings() -> Settings:
    """Get application settings. Raises ValueError if API key not configured."""
    settings = Settings()
    if not settings.anthropic_api_key:
        raise ValueError("API key not configured")
    return settings
