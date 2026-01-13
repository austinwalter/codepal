# Codepal Architecture

Detailed implementation documentation for developers.

## Project Instructions

This project uses `PLAN.md` as a project-specific instructions file that gets automatically loaded into the system prompt. It defines coding conventions, development phases, and project rules. Always read `PLAN.md` first when working on this codebase.

## Tech Stack

- **Runtime**: Bun
- **Language**: TypeScript
- **UI Framework**: React 19 + Ink (terminal UI)
- **API Client**: @anthropic-ai/sdk
- **Styling**: Chalk
- **Schema Validation**: Zod (target)
- **Syntax Highlighting**: highlight.js (target)
- **Image Processing**: sharp (target)
- **Process Spawning**: spawn-rx / cross-spawn (target)

## Project Structure

```
src/
├── index.tsx                # Entry point, CLI argument parsing
├── agent/
│   ├── index.ts             # Agent exports
│   ├── loop.ts              # ReAct agent loop
│   ├── context.ts           # Conversation context management
│   ├── prompts.ts           # System prompt building
│   └── events.ts            # Agent event types
├── agents/                  # Built-in agent definitions (markdown)
│   ├── index.ts             # Agent loader exports
│   ├── loader.ts            # Markdown frontmatter parser
│   ├── explore.md           # Explore agent
│   ├── bash.md              # Bash agent
│   ├── general-purpose.md   # General-purpose agent
│   └── plan.md              # Plan agent
├── plugins/                 # Bundled plugins
│   ├── review-toolkit/
│   │   └── agents/          # code-reviewer, code-simplifier, silent-failure-hunter
│   └── feature-dev/
│       └── agents/          # code-architect
├── tools/
│   ├── index.ts             # Tool exports
│   ├── base.ts              # Base tool class/interface
│   ├── registry.ts          # Tool registration
│   ├── read.ts              # Read file tool
│   ├── write.ts             # Write file tool
│   ├── edit.ts              # Edit file tool
│   ├── glob.ts              # Find files by pattern
│   ├── grep.ts              # Search file contents
│   ├── bash.ts              # Execute shell commands
│   ├── task.ts              # Sub-agent spawning
│   ├── todo-write.ts        # Task progress tracking
│   ├── web-fetch.ts         # Fetch and process web pages
│   └── web-search.ts        # Web search (mock provider)
├── components/
│   ├── index.ts             # Component exports
│   ├── App.tsx              # Main application component
│   ├── StreamingText.tsx    # Streaming response display
│   ├── ThinkingIndicator.tsx # Thinking/loading spinner
│   ├── ToolUse.tsx          # Tool invocation display
│   ├── ToolResult.tsx       # Tool result display
│   ├── UserInput.tsx        # User input component
│   ├── StatusBar.tsx        # Token/cost status bar
│   ├── Welcome.tsx          # Welcome message
│   └── Help.tsx             # Help overlay
├── hooks/
│   ├── index.ts             # Hook exports
│   ├── useAgent.ts          # Agent state hook
│   └── useStreaming.ts      # Streaming response hook
├── config/
│   ├── index.ts             # Config exports
│   ├── settings.ts          # Settings management
│   └── themes.ts            # Color themes
├── session/
│   ├── index.ts             # Session exports
│   ├── manager.ts           # Session persistence
│   └── export.ts            # Export to markdown/JSON
└── summarizer/
    └── (auto-summarization)
```

## Core Components

### Entry Point (`index.tsx`)

Main entry point using Ink for terminal UI.

**Responsibilities:**
- Parse command-line arguments
- Initialize configuration
- Render React app to terminal
- Handle process signals (Ctrl+C, etc.)

### Agent Loop (`agent/loop.ts`)

Implements the ReAct pattern:

```
1. Receive user message
2. Send to LLM with tools
3. If LLM returns tool_use:
   a. Execute the tool
   b. Send result back to LLM
   c. Repeat from step 3
4. If LLM returns text:
   a. Display to user
   b. Wait for next input
```

### Context Manager (`agent/context.ts`)

Manages conversation history.

**Responsibilities:**
- Store message history (user, assistant, tool results)
- Handle context window limits
- Support auto-summarization for long conversations

### Tool Registry (`tools/registry.ts`)

Pattern for registering and executing tools:

```typescript
const registry = new ToolRegistry();
registry.register(new ReadTool());
registry.register(new WriteTool());

// Get tool definitions for API
const definitions = registry.getAllDefinitions();

// Execute tool by name
const result = await registry.execute("Read", { file_path: "/path/to/file" });
```

### React Components (`components/`)

Terminal UI built with Ink:

- **App.tsx** - Main application shell, state management
- **StreamingText.tsx** - Renders streaming LLM responses
- **ThinkingIndicator.tsx** - Spinner with elapsed time
- **ToolUse.tsx** - Shows tool being invoked with params
- **ToolResult.tsx** - Displays tool execution results
- **UserInput.tsx** - Text input with history support
- **StatusBar.tsx** - Token usage and cost display

### Configuration (`config/settings.ts`)

Settings loaded from multiple sources (in priority order):
1. Command-line arguments
2. Environment variables (`ANTHROPIC_API_KEY`, `CLAUDE_AGENT_*`)
3. Config file (`~/.codepal/config.json`)

## Data Flow

### User Input → Response

```
User Input
    │
    ▼
┌─────────────────┐
│ Parse Input     │ ──► Slash command? ──► Handle command
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Add to Context  │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ API Request     │ ──► System prompt + messages + tools
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Stream Response │ ──► Display text as it arrives
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Tool Use?       │ ──► Yes ──► Execute ──► Loop back
└────────┬────────┘
         │ No
         ▼
    Display Response
```

### Tool Execution

```
Tool Call from LLM
    │
    ▼
┌─────────────────┐
│ Validate Params │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Execute Tool    │ ──► File I/O, shell, etc.
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Format Result   │ ──► Truncate if needed
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Return to Agent │ ──► tool_result message
└─────────────────┘
```

## API Integration

### Current Implementation (Anthropic)

```typescript
const response = await client.messages.create({
  model: "claude-sonnet-4-5-20250929",
  max_tokens: 8096,
  system: systemPrompt,
  messages: conversationHistory,
  tools: toolDefinitions,
  stream: true,
});
```

### Tool Definition Format

```typescript
{
  name: "Read",
  description: "Read file contents",
  input_schema: {
    type: "object",
    properties: {
      file_path: { type: "string" }
    },
    required: ["file_path"]
  }
}
```

### Streaming Response Handling

```typescript
for await (const event of response) {
  if (event.type === "content_block_delta") {
    if (event.delta.type === "text_delta") {
      display.append(event.delta.text);
    } else if (event.delta.type === "input_json_delta") {
      toolInput += event.delta.partial_json;
    }
  } else if (event.type === "message_stop") {
    break;
  }
}
```

## Future: Provider Abstraction

```typescript
interface LLMProvider {
  createMessage(options: {
    model: string;
    messages: Message[];
    tools: Tool[];
    stream?: boolean;
  }): AsyncIterator<StreamEvent>;
}

// Implementations
class AnthropicProvider implements LLMProvider { ... }
class OpenAIProvider implements LLMProvider { ... }
class OllamaProvider implements LLMProvider { ... }
```

## Refactoring Roadmap

### Current State vs Target

| Area | Current | Target |
|------|---------|--------|
| React | 18.3.1 | 19.2.0 |
| CLI parsing | Manual/basic | Commander |
| Schema validation | None | Zod |
| Syntax highlighting | None | highlight.js (~190 languages) |
| Image processing | None | sharp 0.33.5 |
| Process spawning | Bun.$ | spawn-rx / cross-spawn |
| Terminal utilities | chalk only | ansi-escapes, strip-ansi, wrap-ansi, cli-cursor, cli-boxes |
| Providers | Anthropic only | Anthropic, AWS Bedrock, Google Vertex, Azure OpenAI |
| Reactive streams | None | RxJS |

### Phase 1: Core Dependencies

```bash
bun add react@19 zod commander
bun add -d @types/react@19
```

| File | Changes |
|------|---------|
| `package.json` | Add zod, commander, upgrade react |
| `src/index.tsx` | Refactor CLI parsing to Commander |
| `src/tools/base.ts` | Add Zod schema definitions |
| `src/tools/*.ts` | Add input validation with Zod |

### Phase 2: Terminal Improvements

```bash
bun add highlight.js cli-cursor ansi-escapes strip-ansi wrap-ansi cli-boxes
```

| File | Changes |
|------|---------|
| `src/components/StreamingText.tsx` | Add highlight.js for code blocks |
| `src/components/App.tsx` | Better cursor handling |
| New: `src/utils/terminal.ts` | Terminal utility wrappers |

### Phase 3: Image Support

```bash
bun add sharp
```

| File | Changes |
|------|---------|
| `src/tools/read.ts` | Add image support with sharp |
| New: `src/utils/image.ts` | Image processing utilities |

### Phase 4: Process Management

```bash
bun add spawn-rx cross-spawn
```

Improve Bash tool with reactive process spawning, better stream handling, and proper signal handling.

### Phase 5: Multi-Provider Support

```bash
bun add @aws-sdk/client-bedrock-runtime google-auth-library @azure/identity
```

| File | Changes |
|------|---------|
| New: `src/providers/base.ts` | Provider interface |
| New: `src/providers/anthropic.ts` | Anthropic implementation |
| New: `src/providers/bedrock.ts` | AWS Bedrock implementation |
| New: `src/providers/vertex.ts` | Google Vertex implementation |
| `src/agent/loop.ts` | Use provider abstraction |
| `src/config/settings.ts` | Provider configuration |

---

## Testing

### Unit Tests
```bash
bun test
```

- Tool execution with mocked filesystem
- Context management
- Configuration loading

### Integration Tests
- Full agent loop with mock API
- Session save/load
- CLI command handling

### Type Checking
```bash
bun run typecheck
```

### Manual Testing
- Interactive sessions
- Edge cases (large files, timeouts)
- UI rendering across terminals

---

## Claude Code Tool Execution Architecture

Based on analysis of Claude Code v2.1.6 (see `reference/TOOL_EXECUTION.md`), here's how tool execution works:

### Tool Definition Interface

Each tool implements this interface:

```typescript
interface ToolDefinition {
    name: string;                      // Tool identifier (e.g., "Bash", "Read")
    inputSchema: ZodSchema;            // Zod schema for input validation
    outputSchema: ZodSchema;           // Schema for output structure
    maxResultSizeChars: number;        // Maximum result size (default varies)
    strict: boolean;                   // Strict schema validation

    // Descriptive methods
    description(input): Promise<string>;     // Human-readable description
    prompt(): Promise<string>;               // System prompt for tool usage
    userFacingName(input): string;           // Display name in UI
    getToolUseSummary(input): string | null; // Brief summary for UI

    // Capability flags
    isEnabled(): boolean;                    // Whether tool is available
    isReadOnly(input): boolean;              // Whether tool modifies state
    isConcurrencySafe(input): boolean;       // Can run in parallel with others

    // Lifecycle methods
    checkPermissions(input, context): Promise<PermissionResult>;
    validateInput(input, context): Promise<ValidationResult>;
    call(input, context, ...): Promise<ToolResult>;

    // React rendering methods
    renderToolUseMessage(input, opts): JSX.Element;
    renderToolUseProgressMessage(input, opts): JSX.Element;
    renderToolResultMessage(result, opts): JSX.Element;
    renderToolUseRejectedMessage(input, opts): JSX.Element;
    renderToolUseErrorMessage(error, opts): JSX.Element;

    // API formatting
    mapToolResultToToolResultBlockParam(result, toolUseId): ToolResultBlock;
}
```

### Execution Pipeline

```
Tool Use from API Response
    │
    ▼
┌─────────────────┐
│ Tool Resolution │ ──► Look up tool definition by name
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Input Validation│ ──► Zod schema + custom validateInput()
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Hook System     │ ──► PreToolUse hooks can allow/deny/modify
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Permission Check│ ──► allow/deny/ask based on rules
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ User Confirm    │ ──► If "ask", show confirmation dialog
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Tool Execution  │ ──► call() with context and progress callback
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Post Hooks      │ ──► PostToolUse hooks for logging/cleanup
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Format Result   │ ──► tool_result block for API
└─────────────────┘
```

### Concurrency Model

The tool execution manager handles parallel vs sequential execution:

```typescript
class ToolExecutionManager {
    canExecuteTool(isConcurrencySafe: boolean): boolean {
        const executing = this.tools.filter(t => t.status === "executing");
        // Can execute if:
        // - No tools currently executing, OR
        // - All executing tools are concurrency-safe AND this tool is safe
        return executing.length === 0 ||
               (isConcurrencySafe && executing.every(t => t.isConcurrencySafe));
    }
}
```

**Concurrency rules:**
- Read-only tools (Read, Glob, Grep) are typically concurrency-safe
- Write tools (Edit, Write, Bash) are NOT concurrency-safe
- Non-safe tools block the queue until completed
- Multiple safe tools can run in parallel

### Tool Result Format

```typescript
{
    tool_use_id: "toolu_xxx",
    type: "tool_result",
    content: "...",        // String or content blocks
    is_error: false        // Optional error flag
}
```

Errors are wrapped in `<tool_use_error>` tags with `is_error: true`.

---

## Hooks System Architecture

Claude Code uses an event-driven hooks system:

### Hook Events

| Event | When Fired |
|-------|------------|
| `PreToolUse` | Before tool execution |
| `PostToolUse` | After tool execution |
| `Stop` | When agent completes |
| `SubagentStop` | When subagent completes |
| `SessionStart` | When session begins |
| `SessionEnd` | When session ends |
| `UserPromptSubmit` | When user submits prompt |
| `PreCompact` | Before context compaction |
| `Notification` | On notifications |
| `PermissionRequest` | On permission prompts |

### Hook Configuration (hooks.json)

```json
{
  "PreToolUse": [{
    "matcher": "Write|Edit",
    "hooks": [{
      "type": "command",
      "command": "bash ${CLAUDE_PLUGIN_ROOT}/scripts/validate.sh",
      "timeout": 30
    }]
  }],
  "PostToolUse": [{
    "matcher": "Bash",
    "hooks": [{
      "type": "prompt",
      "prompt": "Check if the output indicates any security issues"
    }]
  }]
}
```

### Hook Types

1. **Command hooks** - Run shell commands, return JSON response
2. **Prompt hooks** - Use LLM to evaluate (recommended for complex logic)

### Hook Output Format

```json
{
  "decision": "allow",      // allow | deny | ask
  "reason": "Validation passed",
  "updatedInput": { ... },  // Optional: modified tool input
  "systemMessage": "..."    // Optional: message for context
}
```

---

## Plugin System Architecture

Claude Code plugins follow a standardized structure with auto-discovery:

### Plugin Directory Layout

```
plugin-name/
├── .claude-plugin/
│   └── plugin.json          # Manifest (required)
├── commands/                 # Slash commands (.md files)
│   └── review.md            # /review command
├── agents/                   # Subagent definitions (.md files)
│   └── code-reviewer.md
├── skills/                   # Auto-activating skills
│   └── skill-name/
│       ├── SKILL.md         # Required for each skill
│       ├── references/      # Detailed docs
│       └── examples/        # Working examples
├── hooks/
│   ├── hooks.json           # Hook configuration
│   └── scripts/             # Hook handler scripts
├── .mcp.json                # MCP server definitions
└── scripts/                 # Shared utilities
```

### Plugin Manifest (plugin.json)

```json
{
  "name": "plugin-name",
  "version": "1.0.0",
  "description": "Plugin description",
  "author": {
    "name": "Author Name",
    "email": "author@example.com"
  },
  "commands": "./custom-commands",
  "agents": ["./agents", "./specialized-agents"],
  "hooks": "./config/hooks.json",
  "mcpServers": "./.mcp.json"
}
```

### Key Concepts

- **${CLAUDE_PLUGIN_ROOT}** - Portable path variable, always use for plugin resources
- **Auto-discovery** - Components in standard directories load automatically
- **Progressive disclosure** - Skills load metadata first, full content on trigger

---

## Agent Architecture

Agents are autonomous subprocesses with specialized capabilities, defined in markdown files with YAML frontmatter.

### Agent Loading

Agents are loaded from multiple sources with later sources overriding earlier:

```
1. Built-in agents     (src/agents/*.md)
2. Bundled plugins     (src/plugins/[name]/agents/*.md)
3. User plugins        (~/.codepal/plugins/[name]/agents/*.md)
4. User agents         (~/.codepal/agents/*.md)
```

The loader (`src/agents/loader.ts`) parses markdown frontmatter without external dependencies:

```typescript
interface AgentDefinition {
  name: string;
  description: string;
  systemPrompt: string;      // Body of the markdown file
  allowedTools?: string[];   // Tools available to this agent
  defaultModel?: string;     // sonnet, opus, haiku
  maxIterations?: number;    // Max agent loop iterations
  color?: string;            // UI color
  source?: "built-in" | "plugin" | "user";
  pluginName?: string;       // If from a plugin
}

// Get all agents (cached)
const agents = getAllAgents();

// Get specific agent
const agent = getAgent("code-reviewer");
```

### Agent File Format

```markdown
---
name: code-reviewer
description: Use this agent when reviewing code for bugs...
tools: Glob, Grep, Read, Bash
model: sonnet
maxIterations: 20
color: red
---

You are an expert code reviewer...

**Core Responsibilities:**
1. Review code for bugs and style issues
2. Check CLAUDE.md compliance

**Output Format:**
- Issue description with confidence score
- File path and line number
- Suggested fix
```

### Built-in Agent Types

| Agent Type | Location | Purpose |
|------------|----------|---------|
| `Explore` | src/agents/ | Fast codebase exploration (Haiku-powered) |
| `Bash` | src/agents/ | Command execution specialist |
| `general-purpose` | src/agents/ | Multi-step task handling |
| `Plan` | src/agents/ | Architecture and implementation planning |

### Bundled Plugin Agents

| Agent Type | Plugin | Purpose |
|------------|--------|---------|
| `code-reviewer` | review-toolkit | Code review for bugs, security, style |
| `code-simplifier` | review-toolkit | Simplify complex/verbose code |
| `silent-failure-hunter` | review-toolkit | Audit error handling for hidden failures |
| `code-architect` | feature-dev | Design feature architectures |

### Agent Triggering

Agents are invoked via the Task tool:

```typescript
// Example: invoke the code-reviewer agent
{
  "prompt": "Review the authentication module",
  "subagent_type": "code-reviewer",
  "description": "Review auth module"
}
```

---

## MCP (Model Context Protocol) Integration

MCP servers provide external tool integration:

### Server Types

| Type | Use Case |
|------|----------|
| `stdio` | Local CLI tools |
| `sse` | Hosted services with OAuth |
| `http` | REST APIs |
| `websocket` | Real-time bidirectional |

### Configuration (.mcp.json)

```json
{
  "mcpServers": {
    "database": {
      "command": "node",
      "args": ["${CLAUDE_PLUGIN_ROOT}/servers/db-server.js"],
      "env": {
        "DATABASE_URL": "${DATABASE_URL}"
      }
    },
    "api-service": {
      "url": "https://api.example.com/mcp",
      "transport": "sse",
      "headers": {
        "Authorization": "Bearer ${API_TOKEN}"
      }
    }
  }
}
```

### MCP Tool Usage

Tools from MCP servers are namespaced: `mcp__servername__toolname`

Example: `mcp__database__query`, `mcp__github__list_issues`
