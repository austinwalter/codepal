"""Tests for file tools."""

import pytest

from codepal.tools.file_read import ReadTool
from codepal.tools.file_write import WriteTool
from codepal.tools.file_edit import EditTool


class TestReadTool:
    """Tests for ReadTool."""

    @pytest.mark.asyncio
    async def test_read_existing_file(self, sample_file):
        """Test reading an existing file."""
        tool = ReadTool()
        result = await tool.execute(file_path=str(sample_file))

        assert not result.is_error
        assert "def hello():" in result.content
        assert "1\t" in result.content  # Line numbers

    @pytest.mark.asyncio
    async def test_read_nonexistent_file(self):
        """Test reading a file that doesn't exist."""
        tool = ReadTool()
        result = await tool.execute(file_path="/nonexistent/file.txt")

        assert result.is_error
        assert "not found" in result.content.lower()

    @pytest.mark.asyncio
    async def test_read_with_offset_limit(self, sample_file):
        """Test reading with offset and limit."""
        tool = ReadTool()
        result = await tool.execute(
            file_path=str(sample_file),
            offset=2,
            limit=2,
        )

        assert not result.is_error
        # Should start from line 2
        assert "2\t" in result.content


class TestWriteTool:
    """Tests for WriteTool."""

    @pytest.mark.asyncio
    async def test_write_new_file(self, temp_dir):
        """Test writing a new file."""
        tool = WriteTool()
        file_path = temp_dir / "new_file.txt"
        content = "Hello, World!"

        result = await tool.execute(
            file_path=str(file_path),
            content=content,
        )

        assert not result.is_error
        assert file_path.exists()
        assert file_path.read_text() == content

    @pytest.mark.asyncio
    async def test_write_creates_directories(self, temp_dir):
        """Test that writing creates parent directories."""
        tool = WriteTool()
        file_path = temp_dir / "nested" / "dir" / "file.txt"
        content = "Nested content"

        result = await tool.execute(
            file_path=str(file_path),
            content=content,
        )

        assert not result.is_error
        assert file_path.exists()
        assert file_path.read_text() == content


class TestEditTool:
    """Tests for EditTool."""

    @pytest.mark.asyncio
    async def test_edit_file(self, sample_file):
        """Test editing a file."""
        tool = EditTool()

        result = await tool.execute(
            file_path=str(sample_file),
            old_string='print("Hello, World!")',
            new_string='print("Hi there!")',
        )

        assert not result.is_error
        content = sample_file.read_text()
        assert 'print("Hi there!")' in content
        assert 'print("Hello, World!")' not in content

    @pytest.mark.asyncio
    async def test_edit_string_not_found(self, sample_file):
        """Test editing with a string that doesn't exist."""
        tool = EditTool()

        result = await tool.execute(
            file_path=str(sample_file),
            old_string="nonexistent string",
            new_string="replacement",
        )

        assert result.is_error
        assert "not found" in result.content.lower()

    @pytest.mark.asyncio
    async def test_edit_nonexistent_file(self):
        """Test editing a file that doesn't exist."""
        tool = EditTool()

        result = await tool.execute(
            file_path="/nonexistent/file.txt",
            old_string="old",
            new_string="new",
        )

        assert result.is_error
        assert "not found" in result.content.lower()
