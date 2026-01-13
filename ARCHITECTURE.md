# Codepal Architecture

Detailed implementation documentation for developers.

## Tech Stack

- **Runtime**: Bun
- **Language**: TypeScript
- **UI Framework**: React + Ink (terminal UI)
- **API Client**: @anthropic-ai/sdk
- **Styling**: Chalk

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
├── tools/
│   ├── index.ts             # Tool exports
│   ├── base.ts              # Base tool class/interface
│   ├── registry.ts          # Tool registration
│   ├── read.ts              # Read file tool
│   ├── write.ts             # Write file tool
│   ├── edit.ts              # Edit file tool
│   ├── glob.ts              # Find files by pattern
│   ├── grep.ts              # Search file contents
│   └── bash.ts              # Execute shell commands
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
