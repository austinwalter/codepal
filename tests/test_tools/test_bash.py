"""Tests for Bash tool."""

import pytest

from codepal.tools.bash_tool import BashTool


class TestBashTool:
    """Tests for BashTool."""

    @pytest.mark.asyncio
    async def test_simple_command(self):
        """Test running a simple command."""
        tool = BashTool()
        result = await tool.execute(command="echo 'hello world'")

        assert not result.is_error
        assert "hello world" in result.content

    @pytest.mark.asyncio
    async def test_command_with_exit_code(self):
        """Test command that exits with error."""
        tool = BashTool()
        result = await tool.execute(command="exit 1")

        assert result.is_error
        assert "Exit code 1" in result.content

    @pytest.mark.asyncio
    async def test_command_timeout(self):
        """Test command timeout."""
        tool = BashTool(default_timeout_ms=100)
        result = await tool.execute(
            command="sleep 10",
            timeout=100,
        )

        assert result.is_error
        assert "timed out" in result.content.lower()

    @pytest.mark.asyncio
    async def test_command_with_stderr(self):
        """Test command that outputs to stderr."""
        tool = BashTool()
        result = await tool.execute(command="echo 'error' >&2")

        # Not an error if exit code is 0
        assert not result.is_error
        assert "error" in result.content
