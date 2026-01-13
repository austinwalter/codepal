"""Grep tool for searching file contents."""

import re
from pathlib import Path
from typing import Any

from codepal.tools.base import BaseTool, ToolResult


class GrepTool(BaseTool):
    """Search file contents using regex patterns."""

    @property
    def name(self) -> str:
        return "Grep"

    @property
    def description(self) -> str:
        return """Search for patterns in file contents using regex.

- Supports full regex syntax (e.g., "def \\w+", "import.*json")
- Can search in a specific file or directory
- Use glob parameter to filter files (e.g., "*.py")
- Returns matching lines with file path and line number
- Case-insensitive by default"""

    @property
    def input_schema(self) -> dict[str, Any]:
        return {
            "type": "object",
            "properties": {
                "pattern": {
                    "type": "string",
                    "description": "Regex pattern to search for",
                },
                "path": {
                    "type": "string",
                    "description": "File or directory to search in (defaults to current directory)",
                },
                "glob": {
                    "type": "string",
                    "description": "Glob pattern to filter files (e.g., '*.py', '**/*.ts')",
                },
                "case_sensitive": {
                    "type": "boolean",
                    "description": "Whether search is case-sensitive (default: false)",
                },
            },
            "required": ["pattern"],
        }

    async def execute(
        self,
        pattern: str,
        path: str | None = None,
        glob: str | None = None,
        case_sensitive: bool = False,
        **kwargs: Any,
    ) -> ToolResult:
        """Search for pattern in files.

        Args:
            pattern: Regex pattern to search
            path: File or directory to search in
            glob: Glob pattern to filter files
            case_sensitive: Whether to match case

        Returns:
            ToolResult with matching lines or error
        """
        search_path = Path(path) if path else Path.cwd()

        if not search_path.exists():
            return ToolResult(
                content=f"Error: Path not found: {search_path}",
                is_error=True,
            )

        # Compile regex
        flags = 0 if case_sensitive else re.IGNORECASE
        try:
            regex = re.compile(pattern, flags)
        except re.error as e:
            return ToolResult(
                content=f"Error: Invalid regex pattern: {str(e)}",
                is_error=True,
            )

        # Collect files to search
        files_to_search: list[Path] = []
        if search_path.is_file():
            files_to_search = [search_path]
        else:
            glob_pattern = glob if glob else "**/*"
            files_to_search = list(search_path.glob(glob_pattern))

        # Search files
        results: list[str] = []
        max_results = 100
        files_searched = 0
        files_with_matches = 0

        for file_path in files_to_search:
            if not file_path.is_file():
                continue

            files_searched += 1

            try:
                content = file_path.read_text(encoding="utf-8")
                lines = content.splitlines()
                file_has_match = False

                for line_num, line in enumerate(lines, start=1):
                    if regex.search(line):
                        if not file_has_match:
                            files_with_matches += 1
                            file_has_match = True

                        # Truncate long lines
                        display_line = line[:200] + "..." if len(line) > 200 else line
                        results.append(f"{file_path}:{line_num}: {display_line}")

                        if len(results) >= max_results:
                            break

            except (UnicodeDecodeError, PermissionError):
                # Skip binary or unreadable files
                continue

            if len(results) >= max_results:
                break

        if not results:
            return ToolResult(
                content=f"No matches found in {files_searched} files searched"
            )

        summary = f"Found {len(results)} matches in {files_with_matches} files"
        if len(results) >= max_results:
            summary += f" (showing first {max_results})"

        return ToolResult(content=f"{summary}\n\n" + "\n".join(results))
