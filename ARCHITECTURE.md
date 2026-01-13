# Codepal Architecture

Detailed implementation documentation for developers.

## Project Structure

```
src/codepal/
├── __init__.py
├── __main__.py          # Entry point for `python -m codepal`
├── cli.py               # CLI commands and main loop
├── config.py            # Configuration management
├── session.py           # Session persistence
├── summarizer.py        # Context summarization
├── agent/
│   ├── __init__.py
│   ├── loop.py          # ReAct agent loop
│   ├── context.py       # Conversation context
│   └── prompts.py       # System prompt building
├── tools/
│   ├── __init__.py
│   ├── registry.py      # Tool registration
│   ├── read.py          # Read tool
│   ├── write.py         # Write tool
│   ├── edit.py          # Edit tool
│   ├── glob.py          # Glob tool
│   ├── grep.py          # Grep tool
│   └── bash.py          # Bash tool
└── ui/
    ├── __init__.py
    ├── console.py       # Main console output
    ├── themes.py        # Color themes
    ├── diff.py          # Diff display
    ├── progress.py      # Progress indicators
    └── tree.py          # Tree view
```

## Core Components

### CLI Layer (`cli.py`)

Entry point and user interface.

**Responsibilities:**
- Parse command-line arguments (Click framework)
- Handle interactive chat loop
- Process slash commands (`/reset`, `/save`, `/load`, etc.)
- Manage session lifecycle

**Key Functions:**
- `main()` - Entry point, argument parsing
- `interactive_chat()` - Main chat loop
- `run_agent_loop()` - Execute single agent turn

### Agent Loop (`agent/loop.py`)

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

### Context Manager (`agent/context.py`)

Manages conversation history.

**Responsibilities:**
- Store message history (user, assistant, tool results)
- Handle context window limits
- Support auto-summarization for long conversations

### Tool Registry (`tools/registry.py`)

Pattern for registering and executing tools:

```python
registry = ToolRegistry()
registry.register(ReadTool())
registry.register(WriteTool())

# Get tool definitions for API
definitions = registry.get_all_definitions()

# Execute tool by name
result = registry.execute("Read", {"file_path": "/path/to/file"})
```

### Configuration (`config.py`)

Settings loaded from multiple sources (in priority order):
1. Command-line arguments
2. Environment variables (`ANTHROPIC_API_KEY`, `CODEPAL_*`)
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

```python
response = client.messages.create(
    model="claude-sonnet-4-5-20250929",
    max_tokens=8096,
    system=system_prompt,
    messages=conversation_history,
    tools=tool_definitions,
    stream=True,
)
```

### Tool Definition Format

```python
{
    "name": "Read",
    "description": "Read file contents",
    "input_schema": {
        "type": "object",
        "properties": {
            "file_path": {"type": "string"}
        },
        "required": ["file_path"]
    }
}
```

### Streaming Response Handling

```python
for event in response:
    if event.type == "content_block_delta":
        if event.delta.type == "text_delta":
            display.append(event.delta.text)
        elif event.delta.type == "tool_use":
            tool_input += event.delta.partial_json
    elif event.type == "message_stop":
        break
```

## Future: Provider Abstraction

```python
class LLMProvider(Protocol):
    def create_message(
        self,
        model: str,
        messages: list,
        tools: list,
        stream: bool = True,
    ) -> Iterator[StreamEvent]: ...

# Implementations
class AnthropicProvider(LLMProvider): ...
class OpenAIProvider(LLMProvider): ...
class OllamaProvider(LLMProvider): ...
```

## Testing

### Unit Tests
- Tool execution with mocked filesystem
- Context management
- Configuration loading

### Integration Tests
- Full agent loop with mock API
- Session save/load
- CLI command handling

### Manual Testing
- Interactive sessions
- Edge cases (large files, timeouts)
- UI rendering across terminals
