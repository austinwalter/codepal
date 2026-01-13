# Codepal

A CLI-based AI coding agent powered by Claude. Implements a ReAct (Reasoning + Acting) loop that can read, write, edit files, search codebases, and execute shell commands.

## Features

- **Interactive Chat** - Multi-turn conversations with context
- **File Operations** - Read, write, and edit files
- **Code Search** - Find files by pattern and search contents with regex
- **Shell Integration** - Execute bash commands
- **Rich UI** - Terminal output with colors and markdown rendering

## Installation

```bash
pip install -e .
```

## Quick Start

```bash
# Interactive mode
codepal

# With initial prompt
codepal "explain this codebase"

# Non-interactive (print and exit)
codepal -p "list all Python files"

# Check installation
codepal doctor
```

## CLI Options

| Option | Description |
|--------|-------------|
| `-p, --print` | Print response and exit (non-interactive) |
| `--model <model>` | Model to use ('sonnet', 'opus', 'haiku', or full name) |
| `--system-prompt` | Custom system prompt |
| `--append-system-prompt` | Append to default system prompt |
| `--allowed-tools` | Tools to allow (comma/space-separated) |
| `--disallowed-tools` | Tools to deny (comma/space-separated) |
| `--max-turns` | Maximum agent turns |
| `-d, --debug` | Enable debug mode |
| `--verbose` | Verbose error output |
| `-v, --version` | Show version |

## Commands

| Command | Description |
|---------|-------------|
| `doctor` | Check installation health |
| `tools` | List available tools |

## Configuration

Set your API key:

```bash
export ANTHROPIC_API_KEY=your_key_here
```

Optional environment variables:

| Variable | Default | Description |
|----------|---------|-------------|
| `CLAUDE_AGENT_MODEL` | `claude-sonnet-4-5-20250929` | Model to use |
| `CLAUDE_AGENT_MAX_TOKENS` | `8096` | Max tokens per response |
| `CLAUDE_AGENT_MAX_ITERATIONS` | `20` | Max agent loop iterations |
| `CLAUDE_AGENT_BASH_TIMEOUT_MS` | `120000` | Bash timeout (ms) |

## Available Tools

| Tool | Description |
|------|-------------|
| **Read** | Read file contents |
| **Write** | Create or replace files |
| **Edit** | Search and replace edits |
| **Glob** | Find files by pattern |
| **Grep** | Search contents with regex |
| **Bash** | Execute shell commands |

## Development

```bash
# Install with dev dependencies
pip install -e ".[dev]"

# Run tests
pytest tests/

# Run as module
python -m codepal.cli
```

## Requirements

- Python 3.11+
- Anthropic API key
