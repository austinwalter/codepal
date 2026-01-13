# Codepal

A CLI-based AI coding agent powered by Claude. Implements a ReAct (Reasoning + Acting) loop that can read, write, edit files, search codebases, and execute shell commands.

## Features

- **Interactive Chat** - Multi-turn conversations with context
- **Streaming Responses** - See text as it's generated in real-time
- **Extended Thinking** - Enable Claude's extended thinking for complex problems
- **File Operations** - Read, write, and edit files with diff display
- **Code Search** - Find files by pattern and search contents with regex
- **Shell Integration** - Execute bash commands with progress indicators
- **Session Persistence** - Save and resume conversations across sessions
- **Token Tracking** - Monitor token usage and estimated costs
- **Rich UI** - Color themes, syntax highlighting, tree views, and markdown rendering
- **Auto-Summarization** - Automatically condense long conversations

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
| `--json` | Output response as JSON (for scripting) |
| `--max-cost <usd>` | Stop when estimated cost exceeds limit |
| `--dry-run` | Preview tool actions without executing |
| `--context <file>` | Include file in context (repeatable) |
| `--thinking/--no-thinking` | Enable extended thinking mode |
| `--thinking-budget <tokens>` | Max tokens for thinking (default: 10000) |
| `--resume <session_id>` | Resume a previous session by ID |
| `--continue` | Continue the most recent session |
| `--theme <theme>` | UI color theme (default, dark, light, minimal) |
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

## Session Commands

Use these commands during an interactive session:

| Command | Description |
|---------|-------------|
| `/help [topic]` | Show help (topics: tools, commands) |
| `/save [name]` | Save current session |
| `/load <id>` | Load a saved session |
| `/sessions` | List all saved sessions |
| `/export [format]` | Export conversation (markdown, json) |
| `/reset` | Clear conversation history |
| `exit` or `quit` | Exit the program |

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
| `CLAUDE_AGENT_THEME` | `default` | UI theme (default, dark, light, minimal) |
| `CLAUDE_AGENT_ENABLE_THINKING` | `false` | Enable extended thinking |
| `CLAUDE_AGENT_THINKING_BUDGET` | `10000` | Max thinking tokens |
| `CLAUDE_AGENT_AUTO_SAVE_SESSIONS` | `true` | Auto-save on exit |
| `CLAUDE_AGENT_AUTO_SUMMARIZE` | `true` | Auto-summarize long contexts |
| `CLAUDE_AGENT_SUMMARIZE_THRESHOLD` | `50000` | Token threshold for summarization |
| `CLAUDE_AGENT_MAX_COST` | (none) | Max cost limit in USD |
| `CLAUDE_AGENT_DRY_RUN` | `false` | Preview without executing |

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
