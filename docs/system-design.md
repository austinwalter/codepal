# System Design

Architecture and design principles for building an AI coding agent.

## Core Architecture

### The ReAct Pattern

The agent implements a **ReAct (Reasoning + Acting)** loop as a REPL:

```
┌─────────────────────────────────────────────────────────┐
│                      User Input                         │
└─────────────────────┬───────────────────────────────────┘
                      ▼
┌─────────────────────────────────────────────────────────┐
│                  Parse & Add to Context                 │
└─────────────────────┬───────────────────────────────────┘
                      ▼
┌─────────────────────────────────────────────────────────┐
│              Send to LLM with Tools                     │
└─────────────────────┬───────────────────────────────────┘
                      ▼
              ┌───────┴───────┐
              │  Response     │
              │    Type?      │
              └───────┬───────┘
                      │
         ┌────────────┼────────────┐
         ▼            │            ▼
    [tool_use]        │        [text]
         │            │            │
         ▼            │            ▼
┌─────────────────┐   │   ┌─────────────────┐
│ Execute Tool    │   │   │ Display to User │
└────────┬────────┘   │   └─────────────────┘
         │            │
         ▼            │
┌─────────────────┐   │
│ Send Result     │───┘
│ Back to LLM     │
└─────────────────┘
```

### Streaming-First Design

Every component prioritizes real-time feedback:

| Component | Streaming Behavior |
|-----------|-------------------|
| LLM Responses | Text appears as generated |
| Tool Execution | Progress updates during operation |
| File Operations | Incremental results for large files |
| Bash Commands | stdout/stderr streamed in real-time |

### Component Layers

```
┌─────────────────────────────────────────────────────────┐
│                      UI Layer                           │
│         React + Ink terminal components                 │
├─────────────────────────────────────────────────────────┤
│                    Agent Layer                          │
│         ReAct loop, context management                  │
├─────────────────────────────────────────────────────────┤
│                    Tool Layer                           │
│         Tool definitions, execution, validation         │
├─────────────────────────────────────────────────────────┤
│                   Service Layer                         │
│         API clients, MCP, auth, analytics              │
├─────────────────────────────────────────────────────────┤
│                  Platform Layer                         │
│         Filesystem, shell, network                      │
└─────────────────────────────────────────────────────────┘
```

## Design Principles

### 1. Minimal Scaffolding

> "We want people to feel the model as raw as possible"

- The agent is a lightweight shell around the LLM
- Model handles most intelligence
- Delete code with each model upgrade
- Avoid complex business logic

### 2. On-Distribution Technology

Use technologies the model already knows well:

| Good Choices | Why |
|--------------|-----|
| TypeScript | Heavily represented in training data |
| React | Well-understood patterns |
| Standard libraries | Predictable behavior |

| Avoid | Why |
|-------|-----|
| Exotic frameworks | Model may hallucinate APIs |
| Custom DSLs | Requires explicit teaching |
| Bleeding-edge libraries | Not in training data |

### 3. Local Execution

Run directly on the user's system:

- Direct filesystem access (no virtualization)
- Real bash command execution
- Native process spawning
- No container overhead

**Trade-off**: Simplicity over isolation. The permission system provides safety.

### 4. Context as First-Class Citizen

Initialize with comprehensive environment:

```typescript
interface AgentContext {
  workingDirectory: string;
  platform: string;
  osVersion: string;
  currentDate: string;
  gitStatus: {
    branch: string;
    status: string;
    recentCommits: string[];
  };
  projectInstructions: string;  // From CLAUDE.md, etc.
}
```

## Data Flow

### Message Lifecycle

```
User Message
    │
    ▼
┌─────────────────┐
│ Topic Detection │ ─── Determines if new conversation topic
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Context Build   │ ─── System prompt + history + tools
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ API Request     │ ─── Stream to LLM provider
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Response Parse  │ ─── Handle text, tool_use, thinking
└────────┬────────┘
         │
    ┌────┴────┐
    ▼         ▼
[Tool]    [Text]
    │         │
    ▼         ▼
Execute   Display
    │
    ▼
Result → Loop back to API Request
```

### Tool Execution Pipeline

```
Tool Use Block
    │
    ▼
┌─────────────────┐
│ Tool Resolution │ ─── Look up by name
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Input Validation│ ─── Zod schema + custom rules
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Pre-Hooks       │ ─── Can allow/deny/modify
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Permission Check│ ─── allow/deny/ask
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ User Confirm    │ ─── If "ask", show dialog
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Execute         │ ─── call() with progress callback
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Post-Hooks      │ ─── Logging, cleanup
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Format Result   │ ─── tool_result block for API
└─────────────────┘
```

## State Management

### Conversation State

```typescript
interface ConversationState {
  messages: Message[];           // Full history
  tokenCount: number;            // Running total
  readFileCache: Map<string, {   // Files read this session
    content: string;
    timestamp: number;
  }>;
  permissions: PermissionGrant[]; // Session permissions
  activeTools: ToolExecution[];   // Currently running
}
```

### Resume Mechanisms

For error recovery and long-running tasks:

- Checkpoint conversation state periodically
- Retry logic with exponential backoff
- Deterministic safeguards for tool execution
- Session persistence to disk

## Multi-Model Routing

Use different models for different tasks:

| Task Type | Model | Rationale |
|-----------|-------|-----------|
| Complex reasoning | Sonnet/Opus | Needs deep thinking |
| Extended thinking | Sonnet | Supports thinking blocks |
| Command parsing | Haiku | Fast, cheap, sufficient |
| Simple queries | Haiku | Low latency |
| Code generation | Sonnet | Balance of speed/quality |

### Routing Logic

```typescript
function selectModel(task: TaskType): Model {
  switch (task) {
    case 'security_check':
      return 'haiku';  // Fast validation
    case 'file_path_extraction':
      return 'haiku';  // Simple extraction
    case 'code_generation':
      return 'sonnet'; // Quality matters
    case 'architecture_planning':
      return 'opus';   // Complex reasoning
    default:
      return 'sonnet'; // Safe default
  }
}
```

## Extensibility Points

### Plugin Architecture

```
plugin-name/
├── .claude-plugin/
│   └── plugin.json          # Manifest
├── commands/                 # Slash commands
├── agents/                   # Subagent definitions
├── skills/                   # Auto-activating capabilities
├── hooks/                    # Event handlers
└── .mcp.json                # MCP server definitions
```

### MCP Integration

Model Context Protocol for external tools:

```json
{
  "mcpServers": {
    "database": {
      "command": "node",
      "args": ["./servers/db-server.js"],
      "env": { "DATABASE_URL": "${DATABASE_URL}" }
    }
  }
}
```

Tools namespaced as: `mcp__servername__toolname`
