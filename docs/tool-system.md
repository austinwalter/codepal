# Tool System

Complete guide to implementing and managing tools in an AI coding agent.

## Tool Definition Interface

Every tool implements this interface:

```typescript
interface ToolDefinition {
  // Identity
  name: string;

  // Schemas
  inputSchema: ZodSchema;
  outputSchema: ZodSchema;
  maxResultSizeChars: number;
  strict: boolean;

  // Description methods
  description(input: Input): Promise<string>;
  prompt(): Promise<string>;
  userFacingName(input: Input): string;
  getToolUseSummary(input: Input): string | null;

  // Capability flags
  isEnabled(): boolean;
  isReadOnly(input: Input): boolean;
  isConcurrencySafe(input: Input): boolean;

  // Lifecycle methods
  checkPermissions(input: Input, ctx: Context): Promise<PermissionResult>;
  validateInput(input: Input, ctx: Context): Promise<ValidationResult>;
  call(input: Input, ctx: Context): Promise<ToolResult>;

  // React rendering
  renderToolUseMessage(input: Input, opts: RenderOpts): JSX.Element;
  renderToolUseProgressMessage(input: Input, opts: RenderOpts): JSX.Element;
  renderToolResultMessage(result: Result, opts: RenderOpts): JSX.Element;
  renderToolUseRejectedMessage(input: Input, opts: RenderOpts): JSX.Element;
  renderToolUseErrorMessage(error: Error, opts: RenderOpts): JSX.Element;

  // API formatting
  mapToolResultToToolResultBlockParam(result: Result, toolUseId: string): ToolResultBlock;
}
```

## Core Tools

### Read Tool

Read file contents from filesystem.

```typescript
const ReadInputSchema = z.object({
  file_path: z.string(),    // Absolute path required
  offset: z.number().optional(),  // Start line (1-indexed)
  limit: z.number().optional(),   // Number of lines
});

// Capabilities
isReadOnly: () => true,
isConcurrencySafe: () => true,

// Features
- Line numbers in output (cat -n format)
- Truncates lines > 2000 chars
- Supports images (PNG, JPG) via sharp
- Supports PDFs (page extraction)
- Supports Jupyter notebooks (.ipynb)
```

### Write Tool

Create or overwrite files.

```typescript
const WriteInputSchema = z.object({
  file_path: z.string(),    // Absolute path
  content: z.string(),      // File content
});

// Capabilities
isReadOnly: () => false,
isConcurrencySafe: () => false,

// Validation
- File must have been read first (prevents blind overwrites)
- Creates parent directories if needed
```

### Edit Tool

String replacement in files.

```typescript
const EditInputSchema = z.object({
  file_path: z.string(),
  old_string: z.string(),   // Text to find
  new_string: z.string(),   // Replacement text
  replace_all: z.boolean().default(false),
});

// Capabilities
isReadOnly: () => false,
isConcurrencySafe: () => false,

// Validation rules
1. old_string !== new_string
2. File path must be absolute
3. File must exist
4. File must have been read first
5. File not modified since last read
6. old_string must exist in file
7. If multiple matches and !replace_all, error
```

### Glob Tool

Find files by pattern.

```typescript
const GlobInputSchema = z.object({
  pattern: z.string(),      // Glob pattern (e.g., "**/*.ts")
  path: z.string().optional(), // Search root (default: cwd)
});

// Capabilities
isReadOnly: () => true,
isConcurrencySafe: () => true,

// Features
- Returns files sorted by modification time
- Respects .gitignore
```

### Grep Tool

Search file contents.

```typescript
const GrepInputSchema = z.object({
  pattern: z.string(),      // Regex pattern
  path: z.string().optional(),
  glob: z.string().optional(),  // Filter files
  type: z.string().optional(),  // File type (js, py, etc.)
  output_mode: z.enum(['content', 'files_with_matches', 'count']),
  '-A': z.number().optional(),  // Lines after
  '-B': z.number().optional(),  // Lines before
  '-C': z.number().optional(),  // Lines context
  '-i': z.boolean().optional(), // Case insensitive
  '-n': z.boolean().optional(), // Line numbers
  multiline: z.boolean().optional(),
  head_limit: z.number().optional(),
  offset: z.number().optional(),
});

// Built on ripgrep for performance
```

### Bash Tool

Execute shell commands.

```typescript
const BashInputSchema = z.object({
  command: z.string(),
  timeout: z.number().max(600000).optional(),
  description: z.string().optional(),
  run_in_background: z.boolean().optional(),
  dangerouslyDisableSandbox: z.boolean().optional(),
});

// Capabilities
isReadOnly: () => false,  // Commands can modify state
isConcurrencySafe: () => false,

// Features
- Persistent shell session
- Streaming stdout/stderr
- Progress callbacks
- Sandbox mode with network restrictions
- Background execution support
```

### Task Tool

Spawn sub-agents for complex tasks.

```typescript
const TaskInputSchema = z.object({
  prompt: z.string(),
  description: z.string(),  // 3-5 word summary
  subagent_type: z.string(), // Agent type
  model: z.enum(['sonnet', 'opus', 'haiku']).optional(),
  max_turns: z.number().optional(),
  run_in_background: z.boolean().optional(),
  resume: z.string().optional(), // Agent ID to resume
});

// Agent types
- Explore: Fast codebase search (Haiku)
- Plan: Architecture planning
- Bash: Command execution
- general-purpose: Multi-step tasks
```

## Execution Pipeline

### 1. Tool Resolution

```typescript
function resolveTool(name: string): ToolDefinition | null {
  return registry.get(name) ?? null;
}
```

### 2. Input Validation

```typescript
async function validateToolInput(tool: Tool, input: unknown, ctx: Context) {
  // Schema validation
  const parsed = tool.inputSchema.safeParse(input);
  if (!parsed.success) {
    return { valid: false, error: formatZodError(parsed.error) };
  }

  // Custom validation
  const validation = await tool.validateInput(parsed.data, ctx);
  if (!validation.valid) {
    return { valid: false, error: validation.message };
  }

  return { valid: true, data: parsed.data };
}
```

### 3. Hook System

```typescript
// Pre-tool hooks can:
// - allow: Bypass permission check
// - deny: Return error
// - ask: Proceed to permission check
// - modify: Change tool input

const hookResult = await runPreToolHooks(tool, input);
if (hookResult.decision === 'deny') {
  return { error: hookResult.reason };
}
if (hookResult.updatedInput) {
  input = hookResult.updatedInput;
}
```

### 4. Permission Check

```typescript
type PermissionDecision = 'allow' | 'deny' | 'ask';

async function checkPermission(tool: Tool, input: Input): Promise<PermissionDecision> {
  // Check session permissions
  if (sessionPermissions.allows(tool, input)) return 'allow';

  // Check configuration
  if (config.allowedTools.includes(tool.name)) return 'allow';
  if (config.deniedTools.includes(tool.name)) return 'deny';

  // Read-only tools may auto-allow
  if (tool.isReadOnly(input) && config.allowReadOnly) return 'allow';

  return 'ask';
}
```

### 5. User Confirmation

```typescript
// For 'ask' decisions
const userChoice = await promptUser({
  title: tool.userFacingName(input),
  description: tool.description(input),
  input: input,
  options: [
    { label: 'Allow once', value: 'once' },
    { label: 'Allow for session', value: 'session' },
    { label: 'Always allow', value: 'always' },
    { label: 'Deny', value: 'deny' },
  ],
});
```

### 6. Execution

```typescript
async function executeTool(tool: Tool, input: Input, ctx: Context) {
  const result = await tool.call(input, {
    abortController: ctx.abortController,
    readFileState: ctx.readFileState,
    setToolJSX: ctx.setToolJSX,  // UI updates
    progressCallback: ctx.onProgress,
  });

  return result;
}
```

### 7. Result Formatting

```typescript
function formatToolResult(tool: Tool, result: Result, toolUseId: string): ToolResultBlock {
  return {
    type: 'tool_result',
    tool_use_id: toolUseId,
    content: tool.mapResultToContent(result),
    is_error: result.error ? true : undefined,
  };
}
```

## Concurrency Model

### Manager Implementation

```typescript
class ToolExecutionManager {
  private tools: ToolExecution[] = [];

  addTool(block: ToolUseBlock, message: Message) {
    const tool = resolveTool(block.name);
    const isSafe = tool.isConcurrencySafe(block.input);

    this.tools.push({
      id: block.id,
      tool,
      input: block.input,
      status: 'queued',
      isConcurrencySafe: isSafe,
    });

    this.processQueue();
  }

  canExecute(isConcurrencySafe: boolean): boolean {
    const executing = this.tools.filter(t => t.status === 'executing');

    // Can execute if queue is empty
    if (executing.length === 0) return true;

    // Can execute if all executing are safe AND this is safe
    if (isConcurrencySafe && executing.every(t => t.isConcurrencySafe)) {
      return true;
    }

    return false;
  }

  async processQueue() {
    for (const tool of this.tools) {
      if (tool.status !== 'queued') continue;

      if (this.canExecute(tool.isConcurrencySafe)) {
        tool.status = 'executing';
        this.executeTool(tool).then(() => {
          tool.status = 'complete';
          this.processQueue();
        });
      } else if (!tool.isConcurrencySafe) {
        break; // Non-safe tool blocks queue
      }
    }
  }
}
```

### Concurrency Rules

| Tool Type | Concurrency Safe | Behavior |
|-----------|-----------------|----------|
| Read | Yes | Runs in parallel |
| Glob | Yes | Runs in parallel |
| Grep | Yes | Runs in parallel |
| Write | No | Blocks queue |
| Edit | No | Blocks queue |
| Bash | No | Blocks queue |
| Task | Configurable | Depends on agent |

## Error Handling

### Error Types

```typescript
type ToolError =
  | { type: 'validation'; message: string; field?: string }
  | { type: 'permission'; message: string }
  | { type: 'execution'; message: string; cause?: Error }
  | { type: 'timeout'; message: string; elapsed: number }
  | { type: 'cancelled'; message: string };
```

### Error Format

```typescript
function formatToolError(error: ToolError): ToolResultBlock {
  return {
    type: 'tool_result',
    tool_use_id: toolUseId,
    content: `<tool_use_error>${error.message}</tool_use_error>`,
    is_error: true,
  };
}
```

## Telemetry Events

| Event | When |
|-------|------|
| `tool_use_start` | Tool execution begins |
| `tool_use_error` | Tool not found or execution error |
| `tool_use_cancelled` | Tool cancelled via abort |
| `tool_use_rejected` | Permission denied |
| `tool_use_allowed` | Permission granted |
| `tool_use_progress` | Progress update |
| `tool_use_success` | Successful completion |
