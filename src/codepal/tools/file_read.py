"""Read tool for reading file contents."""

from pathlib import Path
from typing import Any

from codepal.tools.base import BaseTool, ToolResult


class ReadTool(BaseTool):
    """Read file contents with line numbers."""

    @property
    def name(self) -> str:
        return "Read"

    @property
    def description(self) -> str:
        return """Reads a file from the local filesystem.

- file_path must be an absolute path
- Returns file contents with line numbers
- By default reads up to 2000 lines from the beginning
- Optionally specify offset (1-indexed) and limit for large files
- Lines longer than 2000 characters are truncated"""

    @property
    def input_schema(self) -> dict[str, Any]:
        return {
            "type": "object",
            "properties": {
                "file_path": {
                    "type": "string",
                    "description": "The absolute path to the file to read",
                },
                "offset": {
                    "type": "integer",
                    "description": "Line number to start reading from (1-indexed)",
                },
                "limit": {
                    "type": "integer",
                    "description": "Maximum number of lines to read",
                },
            },
            "required": ["file_path"],
        }

    async def execute(
        self,
        file_path: str,
        offset: int = 1,
        limit: int = 2000,
        **kwargs: Any,
    ) -> ToolResult:
        """Read file contents.

        Args:
            file_path: Absolute path to the file
            offset: Starting line number (1-indexed)
            limit: Maximum lines to read

        Returns:
            ToolResult with file contents or error
        """
        path = Path(file_path)

        if not path.exists():
            return ToolResult(
                content=f"Error: File not found: {file_path}",
                is_error=True,
            )

        if not path.is_file():
            return ToolResult(
                content=f"Error: Not a file: {file_path}",
                is_error=True,
            )

        try:
            with open(path, "r", encoding="utf-8") as f:
                lines = f.readlines()

            # Apply offset and limit (offset is 1-indexed)
            start = max(0, offset - 1)
            end = start + limit
            selected = lines[start:end]

            # Format with line numbers, truncate long lines
            formatted = []
            max_line_length = 2000
            for i, line in enumerate(selected, start=start + 1):
                line_content = line.rstrip()
                if len(line_content) > max_line_length:
                    line_content = line_content[:max_line_length] + "..."
                formatted.append(f"{i:>6}\t{line_content}")

            if not formatted:
                return ToolResult(content="(empty file)")

            return ToolResult(content="\n".join(formatted))

        except UnicodeDecodeError:
            return ToolResult(
                content=f"Error: Cannot read binary file: {file_path}",
                is_error=True,
            )
        except PermissionError:
            return ToolResult(
                content=f"Error: Permission denied: {file_path}",
                is_error=True,
            )
        except Exception as e:
            return ToolResult(
                content=f"Error reading file: {str(e)}",
                is_error=True,
            )
