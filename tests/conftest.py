"""Pytest fixtures for Claude Agent tests."""

import shutil
import tempfile
from pathlib import Path

import pytest

from codepal.tools.registry import ToolRegistry
from codepal.tools.file_read import ReadTool
from codepal.tools.file_write import WriteTool
from codepal.tools.file_edit import EditTool
from codepal.tools.glob_tool import GlobTool
from codepal.tools.grep_tool import GrepTool
from codepal.tools.bash_tool import BashTool


@pytest.fixture
def temp_dir():
    """Create a temporary directory for tests."""
    dir_path = tempfile.mkdtemp()
    yield Path(dir_path)
    shutil.rmtree(dir_path)


@pytest.fixture
def sample_file(temp_dir):
    """Create a sample Python file for testing."""
    file_path = temp_dir / "sample.py"
    file_path.write_text('''def hello():
    print("Hello, World!")

def goodbye():
    print("Goodbye!")
''')
    return file_path


@pytest.fixture
def tool_registry():
    """Create a tool registry with all tools."""
    registry = ToolRegistry()
    registry.register(ReadTool())
    registry.register(WriteTool())
    registry.register(EditTool())
    registry.register(GlobTool())
    registry.register(GrepTool())
    registry.register(BashTool(default_timeout_ms=5000))
    return registry
