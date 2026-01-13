"""Base tool interface for Claude Agent."""

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any


@dataclass
class ToolResult:
    """Result from tool execution."""

    content: str | list[dict[str, Any]]
    is_error: bool = False
    metadata: dict[str, Any] | None = None


class BaseTool(ABC):
    """Abstract base class for all tools.

    Tools must implement:
    - name: Unique tool identifier (regex: ^[a-zA-Z0-9_-]{1,64}$)
    - description: Detailed description of tool behavior
    - input_schema: JSON Schema for tool parameters
    - execute: Async method to execute the tool
    """

    @property
    @abstractmethod
    def name(self) -> str:
        """Unique tool name."""
        pass

    @property
    @abstractmethod
    def description(self) -> str:
        """Detailed description of tool behavior."""
        pass

    @property
    @abstractmethod
    def input_schema(self) -> dict[str, Any]:
        """JSON Schema for tool parameters."""
        pass

    @abstractmethod
    async def execute(self, **kwargs: Any) -> ToolResult:
        """Execute the tool with given parameters.

        Args:
            **kwargs: Tool-specific parameters matching input_schema

        Returns:
            ToolResult with content and error status
        """
        pass

    def to_api_format(self) -> dict[str, Any]:
        """Convert to Anthropic API tool format."""
        return {
            "name": self.name,
            "description": self.description,
            "input_schema": self.input_schema,
        }
