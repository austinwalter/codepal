# Codepal Features

> **LLM Agnostic**: Codepal is designed to work with any LLM that supports tool use - cloud APIs (Anthropic, OpenAI, Google) or local models (Ollama, llama.cpp, vLLM).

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
- [x] JSON config file (`~/.codepal/config.json`)
- [x] First-run onboarding (prompts for API key)
- [x] `codepal configure` command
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
  - Delegate specialized work to focused sub-agents
  - Each sub-agent has its own system prompt optimized for the task
  - Support for different models per sub-agent (haiku for simple, sonnet for complex)
  - Agent types: Explore (codebase search), Plan (architecture), Bash (commands)
- [ ] **TodoWrite** - Track task progress
- [ ] Image/vision support in Read tool

### Sub-Agents (via Task tool)
- [ ] **code-reviewer** - Review code for bugs, security issues, style violations with confidence scoring
- [ ] **code-architect** - Design feature architectures by analyzing existing codebase patterns
- [ ] **code-simplifier** - Suggest ways to simplify complex/verbose code
- [ ] **silent-failure-hunter** - Audit error handling for hidden failures
- [ ] **test-generator** - Generate unit tests for code
- [ ] **doc-generator** - Generate documentation from code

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

### Project Configuration
- [ ] **CLAUDE.md / CODEPAL.md support** - Project-specific instructions loaded into system prompt
  - Define coding conventions, patterns, and rules
  - Specify testing requirements
  - Document project-specific commands
- [ ] Project-specific configuration (`.codepal.toml`)
- [ ] Project memory - Persistent notes/context per project directory

### Advanced
- [ ] MCP (Model Context Protocol) server support
- [ ] **Hooks system** (pre/post tool execution)
  - `PreToolUse` - Run before tool execution (validation, logging)
  - `PostToolUse` - Run after tool execution (cleanup, notifications)
  - `SessionStart` - Run when session begins
  - `Stop` - Run when agent completes
- [ ] **Skills system** - Loadable skills for specialized tasks
  - Skills are markdown files with instructions + tool access
  - Can be bundled, user-defined, or project-specific
  - Invoked via `/skill-name` commands
- [ ] **Plugins system** - Marketplace for extensions
  - Install plugins from official or custom marketplaces
  - Plugins can provide: agents, skills, hooks, commands, MCP servers
- [ ] Plan mode for complex tasks
- [ ] Multiple concurrent agents
- [ ] Custom tool plugins
- [ ] Multi-model routing - Use Haiku for simple tasks, Sonnet/Opus for complex
- [ ] Rate limit handling - Automatic retry with backoff
- [ ] File watching - React to file changes automatically

### LLM Providers
- [ ] **Provider abstraction layer** - Unified interface for different LLM backends
- [ ] **OpenAI provider** - GPT-4, GPT-4 Turbo support
- [ ] **Ollama provider** - Local models (Llama, Mistral, CodeLlama, etc.)
- [ ] **OpenRouter provider** - Multi-provider gateway
- [ ] **Custom endpoint** - Any OpenAI-compatible API (`--api-base`)
- [ ] **Provider auto-detection** - Based on API key format or config

### Quality of Life
- [ ] Auto-complete for file paths
- [ ] Fuzzy file search
- [ ] Recent files tracking
- [ ] Clipboard integration
- [ ] Screenshot support
