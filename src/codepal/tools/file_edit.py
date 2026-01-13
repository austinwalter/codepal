"""Edit tool for modifying files using search and replace."""

import difflib
from pathlib import Path
from typing import Any

from codepal.tools.base import BaseTool, ToolResult


class EditTool(BaseTool):
    """Edit files using exact string replacement."""

    @property
    def name(self) -> str:
        return "Edit"

    @property
    def description(self) -> str:
        return """Edit a file by replacing specific text with new text.

- old_string must match EXACTLY (including whitespace and indentation)
- The edit will FAIL if old_string is not unique in the file
- Use Read tool first to see exact file contents before editing
- For multiple edits, call Edit multiple times
- new_string can be empty to delete text"""

    @property
    def input_schema(self) -> dict[str, Any]:
        return {
            "type": "object",
            "properties": {
                "file_path": {
                    "type": "string",
                    "description": "The absolute path to the file to edit",
                },
                "old_string": {
                    "type": "string",
                    "description": "The exact text to search for and replace",
                },
                "new_string": {
                    "type": "string",
                    "description": "The text to replace with",
                },
            },
            "required": ["file_path", "old_string", "new_string"],
        }

    async def execute(
        self,
        file_path: str,
        old_string: str,
        new_string: str,
        **kwargs: Any,
    ) -> ToolResult:
        """Edit a file using search and replace.

        Args:
            file_path: Absolute path to the file
            old_string: Text to find (must be unique)
            new_string: Replacement text

        Returns:
            ToolResult with success message or error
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
            content = path.read_text(encoding="utf-8")

            # Check if old_string exists
            if old_string not in content:
                return ToolResult(
                    content="Error: old_string not found in file. "
                    "Use Read tool to see exact file contents.",
                    is_error=True,
                )

            # Count occurrences
            count = content.count(old_string)
            if count > 1:
                return ToolResult(
                    content=f"Error: old_string found {count} times in file. "
                    "Provide more context to make it unique.",
                    is_error=True,
                )

            # Perform replacement
            new_content = content.replace(old_string, new_string, 1)
            path.write_text(new_content, encoding="utf-8")

            # Generate unified diff
            diff_lines = list(
                difflib.unified_diff(
                    content.splitlines(keepends=True),
                    new_content.splitlines(keepends=True),
                    fromfile=f"a/{path.name}",
                    tofile=f"b/{path.name}",
                    lineterm="",
                )
            )
            diff_text = "".join(diff_lines)

            return ToolResult(
                content=f"Successfully edited {file_path}",
                metadata={
                    "diff": diff_text,
                    "file_path": file_path,
                },
            )

        except UnicodeDecodeError:
            return ToolResult(
                content=f"Error: Cannot edit binary file: {file_path}",
                is_error=True,
            )
        except PermissionError:
            return ToolResult(
                content=f"Error: Permission denied: {file_path}",
                is_error=True,
            )
        except Exception as e:
            return ToolResult(
                content=f"Error editing file: {str(e)}",
                is_error=True,
            )
