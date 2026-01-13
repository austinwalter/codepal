# Codepal Features

> **Goal**: A fully-featured AI coding agent with tools, sub-agents, hooks, plugins, and multi-provider support.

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
- [x] **Task** - Spawn sub-agents for complex tasks
  - Delegate specialized work to focused sub-agents
  - Each sub-agent has its own system prompt optimized for the task
  - Support for different models per sub-agent (haiku for simple, opus for complex)
  - Agent types: Explore (fast codebase search), Plan (architecture), Bash (commands), general-purpose
  - Resume agents with `resume` parameter
- [x] **TodoWrite** - Track task progress
  - Task states: pending, in_progress, completed
  - `content` and `activeForm` fields for task descriptions
  - Visual progress display with TodoList component
  - Global state with subscription for reactive UI updates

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

### Setup
- [ ] Install Bun runtime (`curl -fsSL https://bun.sh/install | bash`)

### Tools
- [x] **WebFetch** - Fetch and process web pages with AI summarization
- [x] **WebSearch** - Search the web (mock provider, ready for real API integration)
- [ ] **NotebookEdit** - Edit Jupyter notebooks (.ipynb) cell by cell
- [ ] **AskUserQuestion** - Interactive question dialogs
  - Multi-select support
  - 2-4 options per question
  - User can always provide custom "Other" input
- [ ] **LSP** - Language Server Protocol integration
  - Go-to-definition, find references, hover documentation
  - Supports multiple language servers
- [ ] **KillShell** - Kill running background shell processes
- [ ] **TaskOutput** - Retrieve output from background tasks
- [ ] Image/vision support in Read tool (via sharp 0.33.5)
  - Automatic resizing for large images
  - Support PNG, JPG, GIF, WebP formats
- [ ] PDF support in Read tool

### Sub-Agents (via Task tool)

Agents are loaded from markdown files with YAML frontmatter. Load order (later overrides earlier):
1. Built-in agents (`src/agents/`)
2. Bundled plugins (`src/plugins/[name]/agents/`)
3. User plugins (`~/.codepal/plugins/[name]/agents/`)
4. User agents (`~/.codepal/agents/`)

**Built-in agents** (core functionality):
- [x] **Explore** - Fast codebase exploration (Haiku-powered)
- [x] **Bash** - Command execution specialist
- [x] **general-purpose** - Multi-step task handling
- [x] **Plan** - Architecture and implementation planning

**Bundled plugins**:

*review-toolkit* - Code quality and review tools:
- [x] **code-reviewer** - Review code for bugs, security issues, style violations
  - Confidence scoring (0-100, only report ≥80)
  - CLAUDE.md compliance checking
  - File:line references for issues
- [x] **code-simplifier** - Suggest ways to simplify complex/verbose code
  - Preserve functionality while improving structure
  - Reduce unnecessary complexity and nesting
- [x] **silent-failure-hunter** - Audit error handling for hidden failures
  - Silent catch block detection
  - Missing error logging
  - Inappropriate fallback behavior

*feature-dev* - Feature development tools:
- [x] **code-architect** - Design feature architectures by analyzing existing codebase patterns
  - Multiple approach generation (minimal, clean, pragmatic)
  - Trade-off analysis
  - Implementation roadmaps

**Planned agents**:
- [ ] **code-explorer** - Deep codebase analysis for understanding features
  - Entry point tracing
  - Data flow analysis
  - Key component identification
- [ ] **pr-test-analyzer** - Analyze test coverage quality
  - Behavioral vs line coverage analysis
  - Critical gap identification
  - Edge case coverage
- [ ] **comment-analyzer** - Check comment accuracy and documentation
  - Comment rot detection
  - Misleading documentation
  - Technical debt identification
- [ ] **type-design-analyzer** - Evaluate type design quality
  - Encapsulation rating
  - Invariant expression rating
  - Type usefulness rating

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
- [ ] `/compact` - Manual context compaction
- [ ] `/model` - Switch models mid-session with validation
- [ ] `/cost` or `/usage` - Show token usage, cost, and limits
- [ ] `/context` - Visualize current context and token usage
- [ ] `/stats` - Session statistics and usage graphs
- [ ] `/permissions` - Manage tool permission rules
- [ ] `/mcp` - MCP server management
- [ ] `/plugins` - Plugin discovery and management
- [ ] `/config` or `/settings` - Configuration management
- [x] `/export` - Export conversation to markdown/JSON
- [ ] Keyboard shortcuts
  - Ctrl+C - Cancel current operation
  - Ctrl+D - Exit
  - Ctrl+L - Clear screen
  - Ctrl+R - History search
  - Ctrl+O - Transcript mode
  - Ctrl+B - Background running task
  - Ctrl+G - Edit prompt in external editor
  - Tab - Auto-complete / toggle thinking
  - Shift+Tab - Toggle auto-accept edits
- [x] `?` for shortcuts - Show available keyboard shortcuts
- [x] Cost limits (`--max-cost`) - Set max spend per session
- [x] Dry run mode (`--dry-run`) - Preview changes without executing
- [x] Piping/stdin support - `echo "fix bugs" | codepal`
- [x] JSON output mode (`--json`) - For scripting
- [x] Context files (`--context file1.ts`) - Auto-include specific files
- [ ] `--add-dir` - Add additional working directories
- [ ] `--mcp-config` - Load MCP server configuration
- [ ] `--plugin-dir` - Load plugins from directory
- [ ] `--agent` - Use specific agent configuration
- [ ] `--tools` - Restrict available tools

### UI
- [ ] Collapsible output sections
- [ ] Clickable file paths (OSC 8 hyperlinks)
- [ ] Clickable image references
- [ ] Word-level diff display
- [ ] Spinner with token counter and elapsed time
- [ ] Progress bars for long operations
- [ ] Agent color coding
- [ ] Theme picker with syntax highlighting toggle
- [ ] Status line customization
- [ ] IME support for CJK input

### Project Configuration
- [ ] **Project instructions file support** (e.g., PLAN.md, CLAUDE.md, CODEPAL.md)
  - Automatically loaded into system prompt when working in that directory
  - Define coding conventions, patterns, and rules
  - Specify testing requirements and commands
  - Document project-specific rules and preferences
  - List important files and architecture decisions
  - @-mention file imports (`@path/to/file.md`)
- [ ] `.claude/rules/` directory support
- [ ] `.claude/settings.json` for project-specific settings
- [ ] `.claude/commands/` for custom slash commands
- [ ] `.claude/agents/` for custom agents
- [ ] `.claude/skills/` for custom skills
- [ ] `/memory` command for editing project memory
- [ ] Project trust dialog for sensitive operations

### Advanced
- [ ] **MCP (Model Context Protocol) server support**
  - Server types: stdio (local), SSE (hosted), HTTP (REST), WebSocket
  - OAuth support for authenticated services
  - Environment variable expansion in configs
  - Tool namespacing: `mcp__servername__toolname`
- [ ] **Hooks system** (event-driven automation)
  - `PreToolUse` - Run before tool execution (validation, modification)
  - `PostToolUse` - Run after tool execution (cleanup, notifications)
  - `SessionStart` - Run when session begins
  - `SessionEnd` - Run when session ends
  - `Stop` - Run when agent completes
  - `SubagentStop` - Run when subagent completes
  - `UserPromptSubmit` - Run when user submits prompt
  - `PreCompact` - Run before context compaction
  - `PermissionRequest` - Run on permission prompts
  - `Notification` - Run on notifications
  - Hook types: command (shell), prompt (LLM-based)
  - Hook output: allow/deny/ask with optional input modification
- [ ] **Skills system** - Auto-activating capabilities
  - Skills are directories with SKILL.md files
  - Progressive disclosure: metadata → SKILL.md → references/examples
  - Auto-triggered based on description matching
  - Version and dependency tracking
- [ ] **Plugins system** - Extensibility platform
  - Plugin directory structure with .claude-plugin/plugin.json manifest
  - Component types: commands, agents, skills, hooks
  - Auto-discovery of components in standard directories
  - ${CLAUDE_PLUGIN_ROOT} for portable paths
  - Marketplace support for plugin distribution
- [ ] **Plan mode** for complex tasks
  - EnterPlanMode / ExitPlanMode tools
  - Plan file persistence
  - Permission requests in plan
- [ ] Background agents and tasks
  - Run agents asynchronously
  - Ctrl+B to background running tasks
  - TaskOutput to retrieve results
- [ ] Multi-model routing
  - Use Haiku for simple tasks (fast, cheap)
  - Use Sonnet for balanced tasks
  - Use Opus for complex reasoning
  - Per-agent model configuration
- [ ] Rate limit handling - Automatic retry with backoff
- [ ] Sandboxed bash execution - Network restrictions, command validation

### LLM Providers
- [ ] **Provider abstraction layer** - Unified interface for different LLM backends
- [ ] **AWS Bedrock provider** - Claude models via AWS
  - @aws-sdk/client-bedrock-runtime
  - AWS credential chain support
  - Cross-region inference
- [ ] **Google Vertex AI provider** - Claude models via Google Cloud
  - google-auth-library
  - Project/location configuration
- [ ] **Azure OpenAI provider** - OpenAI models via Azure
  - @azure/identity for authentication
- [ ] **OpenAI provider** - GPT-4, GPT-4 Turbo support
- [ ] **Ollama provider** - Local models (Llama, Mistral, CodeLlama, etc.)
- [ ] **Custom endpoint** - Any OpenAI-compatible API (`--api-base`)

### Quality of Life
- [ ] Auto-complete for file paths with Tab
- [ ] Fuzzy file search with @ mentions
- [ ] Recent files tracking
- [ ] Clipboard integration (Ctrl+V for images)
- [ ] Screenshot support
- [ ] Vim mode with full motion support
  - Movement: h, j, k, l, w, b, e, 0, $, ^
  - Operators: d, c, y with yy/Y
  - Text objects: iw, aw, i", a", i(, a(, etc.
  - f/F/t/T motions with ; and , repeat
  - >> and << for indent/dedent
- [ ] Ctrl+R history search (like bash/zsh)
- [ ] Named sessions with /rename
- [ ] @-mention files, directories, and MCP resources
- [ ] Image paste with dimension metadata
- [ ] Message queuing while agent works
- [ ] Real-time steering during execution
- [ ] Transcript mode (Ctrl+O) for reviewing output
- [ ] /rewind to undo code changes
- [ ] /terminal-setup for common terminals
- [ ] Shift+Tab for auto-accept edits mode toggle
- [ ] Alt+P to switch models mid-prompt
