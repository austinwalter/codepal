"""Bash tool for executing shell commands."""

import asyncio
from pathlib import Path
from typing import Any

from codepal.tools.base import BaseTool, ToolResult


class BashTool(BaseTool):
    """Execute bash commands."""

    def __init__(self, default_timeout_ms: int = 120000) -> None:
        """Initialize bash tool.

        Args:
            default_timeout_ms: Default command timeout in milliseconds
        """
        self._default_timeout_ms = default_timeout_ms

    @property
    def name(self) -> str:
        return "Bash"

    @property
    def description(self) -> str:
        return """Execute a bash command.

- Commands run in the current working directory
- Use absolute paths for file operations
- Default timeout is 2 minutes (120000ms), max is 10 minutes
- Captures both stdout and stderr
- Returns exit code on failure
- Avoid interactive commands that require user input"""

    @property
    def input_schema(self) -> dict[str, Any]:
        return {
            "type": "object",
            "properties": {
                "command": {
                    "type": "string",
                    "description": "The bash command to execute",
                },
                "timeout": {
                    "type": "integer",
                    "description": "Timeout in milliseconds (max 600000)",
                },
            },
            "required": ["command"],
        }

    async def execute(
        self,
        command: str,
        timeout: int | None = None,
        **kwargs: Any,
    ) -> ToolResult:
        """Execute a bash command.

        Args:
            command: Shell command to execute
            timeout: Command timeout in milliseconds

        Returns:
            ToolResult with command output or error
        """
        # Calculate timeout
        timeout_ms = min(
            timeout if timeout is not None else self._default_timeout_ms,
            600000,  # Max 10 minutes
        )
        timeout_sec = timeout_ms / 1000

        try:
            # Create subprocess
            process = await asyncio.create_subprocess_shell(
                command,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                cwd=Path.cwd(),
            )

            try:
                stdout, stderr = await asyncio.wait_for(
                    process.communicate(),
                    timeout=timeout_sec,
                )
            except asyncio.TimeoutError:
                process.kill()
                await process.wait()
                return ToolResult(
                    content=f"Command timed out after {timeout_sec:.1f}s",
                    is_error=True,
                )

            # Build output
            output_parts: list[str] = []

            if stdout:
                stdout_text = stdout.decode("utf-8", errors="replace")
                output_parts.append(stdout_text)

            if stderr:
                stderr_text = stderr.decode("utf-8", errors="replace")
                if stderr_text.strip():
                    output_parts.append(f"STDERR:\n{stderr_text}")

            output = "\n".join(output_parts) if output_parts else "(no output)"

            # Truncate large outputs
            max_length = 30000
            if len(output) > max_length:
                output = output[:max_length] + "\n\n... (output truncated)"

            # Check return code
            if process.returncode != 0:
                return ToolResult(
                    content=f"Exit code {process.returncode}\n{output}",
                    is_error=True,
                )

            return ToolResult(content=output)

        except Exception as e:
            return ToolResult(
                content=f"Error executing command: {str(e)}",
                is_error=True,
            )
