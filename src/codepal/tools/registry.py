"""Tool registry for managing and executing tools."""

from typing import Any

from codepal.tools.base import BaseTool, ToolResult


class ToolRegistry:
    """Manages tool registration and execution."""

    def __init__(self) -> None:
        self._tools: dict[str, BaseTool] = {}

    def register(self, tool: BaseTool) -> None:
        """Register a tool.

        Args:
            tool: Tool instance to register

        Raises:
            ValueError: If tool name is already registered
        """
        if tool.name in self._tools:
            raise ValueError(f"Tool '{tool.name}' already registered")
        self._tools[tool.name] = tool

    def get(self, name: str) -> BaseTool | None:
        """Get a tool by name.

        Args:
            name: Tool name

        Returns:
            Tool instance or None if not found
        """
        return self._tools.get(name)

    def get_all_definitions(self) -> list[dict[str, Any]]:
        """Get all tool definitions for API.

        Returns:
            List of tool definitions in Anthropic API format
        """
        return [tool.to_api_format() for tool in self._tools.values()]

    async def execute(
        self,
        name: str,
        tool_input: dict[str, Any],
        dry_run: bool = False,
    ) -> ToolResult:
        """Execute a tool by name.

        Args:
            name: Tool name
            tool_input: Tool parameters
            dry_run: If True, return what would happen without executing

        Returns:
            ToolResult with content and error status
        """
        tool = self._tools.get(name)
        if not tool:
            return ToolResult(
                content=f"Error: Unknown tool '{name}'",
                is_error=True,
            )

        # Dry run mode - describe what would happen without executing
        if dry_run and name in ("Write", "Edit", "Bash"):
            params_str = ", ".join(f"{k}={repr(v)[:50]}" for k, v in tool_input.items())
            return ToolResult(
                content=f"[DRY RUN] Would execute {name}({params_str})",
                is_error=False,
                metadata={"dry_run": True},
            )

        try:
            return await tool.execute(**tool_input)
        except Exception as e:
            return ToolResult(
                content=f"Error executing {name}: {str(e)}",
                is_error=True,
            )

    def __len__(self) -> int:
        return len(self._tools)

    def __contains__(self, name: str) -> bool:
        return name in self._tools
