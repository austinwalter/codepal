"""Configuration management for Claude Agent."""

from pydantic import Field
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    anthropic_api_key: str = Field(..., alias="ANTHROPIC_API_KEY")
    model: str = Field(default="claude-sonnet-4-5-20250929")
    max_tokens: int = Field(default=8096)
    max_iterations: int = Field(default=20)
    bash_timeout_ms: int = Field(default=120000)  # 2 minutes

    # UI Settings
    theme: str = Field(default="default")

    model_config = {
        "env_prefix": "CLAUDE_AGENT_",
        "env_file": ".env",
        "extra": "ignore",
    }


def get_settings() -> Settings:
    """Get application settings."""
    return Settings()
