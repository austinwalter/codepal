# Codepal Features

## Done

### Core
- [x] ReAct agent loop (Reasoning + Acting pattern)
- [x] Anthropic API integration
- [x] Conversation context management
- [x] Configurable max iterations
- [x] System prompt customization (`--system-prompt`, `--append-system-prompt`)

### Tools
- [x] **Read** - Read files from filesystem
- [x] **Write** - Write/create files
- [x] **Edit** - Edit existing files with string replacement
- [x] **Glob** - Find files by pattern
- [x] **Grep** - Search file contents with regex
- [x] **Bash** - Execute shell commands with timeout

### CLI
- [x] Interactive chat mode
- [x] Print mode (`-p/--print`) for non-interactive use
- [x] Model selection (`--model`)
- [x] Tool filtering (`--allowed-tools`, `--disallowed-tools`)
- [x] Max turns limit (`--max-turns`)
- [x] Debug and verbose modes
- [x] Version flag

### UI
- [x] Rich console output with colors
- [x] Markdown rendering for responses
- [x] Thinking spinner with elapsed time
- [x] Tool use display with parameters
- [x] Tool result summaries
- [x] Input options help (`?`)
- [x] Syntax highlighting for code blocks
- [x] Progress bars for long operations (Bash commands)
- [x] File diffs display (Edit tool)
- [x] Tree view for file listings (Glob tool)
- [x] Color themes (`--theme`, `CLAUDE_AGENT_THEME`)

### Commands
- [x] `/reset` - Clear conversation
- [x] `exit`/`quit` - Exit program
- [x] `doctor` - Check installation health
- [x] `tools` - List available tools
- [x] `/save [name]` - Save current session
- [x] `/load <id>` - Load a saved session
- [x] `/sessions` - List saved sessions

### Configuration
- [x] Environment variable support (`ANTHROPIC_API_KEY`)
- [x] `.env` file loading
- [x] Model aliases (sonnet, opus, haiku)

### Core Features
- [x] Streaming responses (real-time text as it arrives)
- [x] Extended thinking support (`--thinking`, `--thinking-budget`)
- [x] Token/cost tracking (displayed after each response)
- [x] Session persistence (`/save`, `/load`, `--resume`)
- [x] Conversation history across sessions (`--continue`)
- [x] Auto-summarization for long contexts (configurable threshold)

---

## To Do

### Tools
- [ ] **WebFetch** - Fetch and process web pages
- [ ] **WebSearch** - Search the web
- [ ] **NotebookEdit** - Edit Jupyter notebooks
- [ ] **Task** - Spawn sub-agents for complex tasks
- [ ] **TodoWrite** - Track task progress
- [ ] Image/vision support in Read tool

### Git Integration
- [ ] Git status awareness in system prompt
- [ ] Commit creation helper
- [ ] PR creation with `gh` CLI
- [ ] Branch management

### Safety & Permissions
- [ ] Permission prompts for dangerous operations
- [ ] Sandboxed bash execution
- [ ] File operation confirmations
- [ ] Secrets detection (prevent committing .env, etc.)

### CLI
- [x] `/help` command with detailed usage
- [ ] `/compact` - Toggle compact output mode
- [ ] `/model` - Switch models mid-session
- [ ] `/cost` - Show token usage and cost
- [ ] `/history` - Show conversation history
- [ ] `/undo` - Undo last action
- [x] `/export` - Export conversation to markdown/JSON
- [ ] Keyboard shortcuts (ctrl+c handling improvements)
- [x] `?` for shortcuts - Show available keyboard shortcuts
  - Display help overlay when `?` is pressed at empty prompt
  - Show keybindings: Ctrl+C (cancel), Ctrl+D (exit), Ctrl+L (clear), Up/Down (history)
  - List available slash commands with brief descriptions
- [x] Cost limits (`--max-cost`) - Set max spend per session
- [x] Dry run mode (`--dry-run`) - Preview changes without executing
- [x] Piping/stdin support - `echo "fix bugs" | codepal`
- [x] JSON output mode (`--json`) - For scripting
- [x] Context files (`--context file1.py`) - Auto-include specific files

### UI
- [ ] Collapsible output sections

### Advanced
- [ ] MCP (Model Context Protocol) server support
- [ ] Hooks system (pre/post tool execution)
- [ ] Plan mode for complex tasks
- [ ] Multiple concurrent agents
- [ ] Custom tool plugins
- [ ] Project-specific configuration (`.codepal.toml`)
- [ ] Multi-model routing - Use Haiku for simple tasks, Sonnet/Opus for complex
- [ ] Rate limit handling - Automatic retry with backoff
- [ ] Project memory - Persistent notes/context per project directory
- [ ] File watching - React to file changes automatically

### Quality of Life
- [ ] Auto-complete for file paths
- [ ] Fuzzy file search
- [ ] Recent files tracking
- [ ] Clipboard integration
- [ ] Screenshot support
