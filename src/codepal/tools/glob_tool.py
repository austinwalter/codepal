"""Glob tool for finding files by pattern."""

import glob as glob_module
from pathlib import Path
from typing import Any

from codepal.tools.base import BaseTool, ToolResult


class GlobTool(BaseTool):
    """Find files using glob patterns."""

    @property
    def name(self) -> str:
        return "Glob"

    @property
    def description(self) -> str:
        return """Find files matching a glob pattern.

- Supports patterns like "**/*.py", "src/**/*.ts", "*.md"
- Returns matching file paths sorted by modification time (newest first)
- Use to find files before reading or editing
- Searches recursively when using ** pattern"""

    @property
    def input_schema(self) -> dict[str, Any]:
        return {
            "type": "object",
            "properties": {
                "pattern": {
                    "type": "string",
                    "description": "Glob pattern to match files (e.g., '**/*.py')",
                },
                "path": {
                    "type": "string",
                    "description": "Directory to search in (defaults to current directory)",
                },
            },
            "required": ["pattern"],
        }

    async def execute(
        self,
        pattern: str,
        path: str | None = None,
        **kwargs: Any,
    ) -> ToolResult:
        """Find files matching a glob pattern.

        Args:
            pattern: Glob pattern to match
            path: Base directory for search (optional)

        Returns:
            ToolResult with matching file paths or error
        """
        search_path = Path(path) if path else Path.cwd()

        if not search_path.exists():
            return ToolResult(
                content=f"Error: Directory not found: {search_path}",
                is_error=True,
            )

        if not search_path.is_dir():
            return ToolResult(
                content=f"Error: Not a directory: {search_path}",
                is_error=True,
            )

        try:
            full_pattern = str(search_path / pattern)
            matches = glob_module.glob(full_pattern, recursive=True)

            # Filter to only files (not directories)
            file_matches = [m for m in matches if Path(m).is_file()]

            # Sort by modification time (newest first)
            file_matches.sort(key=lambda p: Path(p).stat().st_mtime, reverse=True)

            if not file_matches:
                return ToolResult(content="No files found matching pattern")

            # Limit output to prevent overwhelming responses
            max_results = 100
            if len(file_matches) > max_results:
                result = "\n".join(file_matches[:max_results])
                return ToolResult(
                    content=f"{result}\n\n... and {len(file_matches) - max_results} more files"
                )

            return ToolResult(content="\n".join(file_matches))

        except Exception as e:
            return ToolResult(
                content=f"Error in glob search: {str(e)}",
                is_error=True,
            )
