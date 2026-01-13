# Best Practices

Guidelines for building reliable, performant AI coding agents.

## Architecture

### Keep It Simple

1. **Delete code with model upgrades** - As models improve, remove workarounds
2. **Avoid complex business logic** - Let the model handle intelligence
3. **Use familiar technologies** - TypeScript, React, standard libraries
4. **Prefer composition over inheritance** - Smaller, focused components

### Streaming First

Always provide real-time feedback:

```typescript
// Good: Stream progress
async function* executeWithProgress(command: string) {
  const process = spawn(command);
  for await (const chunk of process.stdout) {
    yield { type: 'progress', data: chunk.toString() };
  }
  yield { type: 'complete', exitCode: process.exitCode };
}

// Bad: Wait for completion
async function execute(command: string) {
  const result = await exec(command);
  return result.stdout;  // User sees nothing until done
}
```

### Fail Fast, Recover Gracefully

```typescript
// Validate early
const result = schema.safeParse(input);
if (!result.success) {
  return { error: formatZodError(result.error) };
}

// Checkpoint for recovery
await saveCheckpoint(state);
try {
  await riskyOperation();
} catch (error) {
  await restoreFromCheckpoint();
  throw error;
}
```

## Tool Design

### Clear Boundaries

Each tool should have a single responsibility:

| Tool | Does | Doesn't |
|------|------|---------|
| Read | Read file contents | Parse or transform |
| Glob | Find files by pattern | Read file contents |
| Bash | Execute commands | Interpret output |

### Input Validation

Always validate with Zod schemas:

```typescript
const BashInputSchema = z.object({
  command: z.string().min(1),
  timeout: z.number().max(600000).optional(),
  description: z.string().optional(),
  run_in_background: z.boolean().optional(),
});
```

### Capability Flags

Tools should declare their characteristics:

```typescript
interface Tool {
  isReadOnly(input: Input): boolean;      // Does it modify state?
  isConcurrencySafe(input: Input): boolean; // Can run in parallel?
  isEnabled(): boolean;                    // Available in current context?
}
```

### Result Size Limits

Prevent context overflow:

```typescript
const MAX_RESULT_SIZE = 30000; // characters

function formatResult(result: string): string {
  if (result.length > MAX_RESULT_SIZE) {
    return result.slice(0, MAX_RESULT_SIZE) +
      '\n\n[Output truncated...]';
  }
  return result;
}
```

## Error Handling

### Structured Error Messages

```typescript
// Good: Actionable error
return {
  error: `File not found: ${path}\n\nDid you mean one of these?\n${suggestions.join('\n')}`,
  is_error: true
};

// Bad: Generic error
return { error: 'Operation failed', is_error: true };
```

### Error Wrapping

```xml
<tool_use_error>
Detailed error message here.
Suggestions for resolution.
</tool_use_error>
```

### Graceful Degradation

```typescript
async function readFile(path: string) {
  try {
    return await fs.readFile(path, 'utf-8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      return { error: `File does not exist: ${path}` };
    }
    if (error.code === 'EACCES') {
      return { error: `Permission denied: ${path}` };
    }
    throw error; // Re-throw unexpected errors
  }
}
```

## Performance

### Parallel When Safe

```typescript
// Read-only operations can parallelize
const [file1, file2, file3] = await Promise.all([
  readFile('a.ts'),
  readFile('b.ts'),
  readFile('c.ts'),
]);

// Write operations must serialize
await writeFile('output.ts', content1);
await writeFile('output.ts', content2); // Depends on first
```

### Concurrency Management

```typescript
class ToolExecutionManager {
  canExecute(tool: Tool): boolean {
    const executing = this.getExecuting();

    if (executing.length === 0) return true;

    if (tool.isConcurrencySafe()) {
      return executing.every(t => t.isConcurrencySafe());
    }

    return false; // Non-safe tool must wait
  }
}
```

### Cache Effectively

```typescript
// Cache file reads within a session
const fileCache = new Map<string, { content: string; mtime: number }>();

async function readFileCached(path: string) {
  const stat = await fs.stat(path);
  const cached = fileCache.get(path);

  if (cached && cached.mtime === stat.mtimeMs) {
    return cached.content;
  }

  const content = await fs.readFile(path, 'utf-8');
  fileCache.set(path, { content, mtime: stat.mtimeMs });
  return content;
}
```

## Context Management

### Token Awareness

```typescript
function estimateTokens(text: string): number {
  // Rough estimate: 4 chars per token
  return Math.ceil(text.length / 4);
}

function shouldSummarize(context: Context): boolean {
  const tokens = estimateTokens(JSON.stringify(context.messages));
  return tokens > SUMMARIZE_THRESHOLD;
}
```

### Progressive Disclosure

Load information on demand:

```typescript
// Skills: Load metadata first, full content on trigger
interface Skill {
  metadata: { name: string; triggers: string[] };
  loadFullContent(): Promise<string>;
}

// Files: Read on first access, cache for session
// Don't pre-load everything into context
```

### Context Compression

For long conversations:

```typescript
async function compressContext(messages: Message[]): Promise<Message[]> {
  const summary = await summarize(messages.slice(0, -10));
  return [
    { role: 'system', content: `Previous conversation summary:\n${summary}` },
    ...messages.slice(-10), // Keep recent messages intact
  ];
}
```

## Testing

### VCR Pattern

Record and replay API interactions:

```typescript
// Record mode
const response = await api.call(request);
await saveRecording(request, response);

// Replay mode
const recording = await loadRecording(request);
return recording.response;
```

### Mock Filesystem

```typescript
const mockFs = {
  '/project/src/index.ts': 'export const main = () => {};',
  '/project/package.json': '{"name": "test"}',
};

const tool = new ReadTool({ fs: createMockFs(mockFs) });
```

### Deterministic Tests

```typescript
// Fix randomness
beforeEach(() => {
  jest.spyOn(Math, 'random').mockReturnValue(0.5);
  jest.useFakeTimers().setSystemTime(new Date('2025-01-01'));
});
```

## User Experience

### Informative Progress

```typescript
// Show what's happening
yield { status: 'Reading file...', file: path };
yield { status: 'Analyzing...', progress: 50 };
yield { status: 'Complete', result: output };
```

### Predictable Behavior

- Same input should produce same output
- Errors should suggest fixes
- Confirmations before destructive actions

### Respect User Time

- Use Haiku for simple tasks (fast, cheap)
- Parallelize independent operations
- Cache aggressively within sessions
