"""Write tool for creating or overwriting files."""

from pathlib import Path
from typing import Any

from codepal.tools.base import BaseTool, ToolResult


class WriteTool(BaseTool):
    """Write content to a file."""

    @property
    def name(self) -> str:
        return "Write"

    @property
    def description(self) -> str:
        return """Write content to a file, creating directories if needed.

- Use for creating new files or completely replacing file contents
- For partial modifications, use the Edit tool instead
- file_path must be an absolute path
- Parent directories are created automatically if they don't exist"""

    @property
    def input_schema(self) -> dict[str, Any]:
        return {
            "type": "object",
            "properties": {
                "file_path": {
                    "type": "string",
                    "description": "The absolute path to the file to write",
                },
                "content": {
                    "type": "string",
                    "description": "The content to write to the file",
                },
            },
            "required": ["file_path", "content"],
        }

    async def execute(
        self,
        file_path: str,
        content: str,
        **kwargs: Any,
    ) -> ToolResult:
        """Write content to a file.

        Args:
            file_path: Absolute path to the file
            content: Content to write

        Returns:
            ToolResult with success message or error
        """
        path = Path(file_path)

        try:
            # Create parent directories if needed
            path.parent.mkdir(parents=True, exist_ok=True)

            # Write content
            with open(path, "w", encoding="utf-8") as f:
                f.write(content)

            return ToolResult(
                content=f"Successfully wrote {len(content)} bytes to {file_path}"
            )

        except PermissionError:
            return ToolResult(
                content=f"Error: Permission denied: {file_path}",
                is_error=True,
            )
        except IsADirectoryError:
            return ToolResult(
                content=f"Error: Path is a directory: {file_path}",
                is_error=True,
            )
        except Exception as e:
            return ToolResult(
                content=f"Error writing file: {str(e)}",
                is_error=True,
            )
