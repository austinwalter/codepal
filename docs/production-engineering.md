# Production Engineering

Practices for building, deploying, and maintaining AI coding agents at scale.

## Development Velocity

### Metrics from Claude Code

| Metric | Value |
|--------|-------|
| Internal releases | 60-100 daily npm packages |
| External releases | ~1 daily public package |
| PR output | ~5 PRs per engineer per day |
| AI-generated code | ~90% written by AI |

### Enabling High Velocity

1. **AI-assisted development** - The agent writes its own code
2. **On-distribution tech** - Use familiar technologies (TypeScript, React)
3. **Minimal complexity** - Delete code with model improvements
4. **Fast iteration** - 20+ prototypes for major features

## Deployment Strategies

### Rainbow Deployments

Gradually shift traffic between versions:

```
Time →
─────────────────────────────────────────────────
v1.0 ████████████████████░░░░░░░░░░░░░░░░░░░░░░░
v1.1 ░░░░░░░░░░░░░░░░░░░░████████████████████░░░░
v1.2 ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░████
```

**Benefits:**
- No disruption to running agents (stateful)
- Gradual rollout catches issues early
- Easy rollback by reversing traffic

### Canary Releases

```typescript
function routeRequest(request: Request): Version {
  // 5% to canary
  if (Math.random() < 0.05) {
    return 'canary';
  }
  return 'stable';
}
```

### Feature Flags

```typescript
const features = {
  newToolExecution: {
    enabled: false,
    rolloutPercentage: 0,
    allowlist: ['internal-users'],
  },
};

function isFeatureEnabled(feature: string, userId: string): boolean {
  const config = features[feature];
  if (!config) return false;
  if (config.allowlist.includes(userId)) return true;
  if (!config.enabled) return false;
  return Math.random() < config.rolloutPercentage;
}
```

## State Management

### Checkpoint Strategy

```typescript
interface Checkpoint {
  id: string;
  timestamp: number;
  conversationState: {
    messages: Message[];
    tokenCount: number;
  };
  toolState: {
    fileCache: Map<string, FileState>;
    permissions: Permission[];
  };
}

async function saveCheckpoint(state: AppState): Promise<string> {
  const checkpoint: Checkpoint = {
    id: generateId(),
    timestamp: Date.now(),
    conversationState: {
      messages: state.messages,
      tokenCount: state.tokenCount,
    },
    toolState: {
      fileCache: state.fileCache,
      permissions: state.permissions,
    },
  };

  await storage.save(`checkpoints/${checkpoint.id}`, checkpoint);
  return checkpoint.id;
}
```

### Resume Mechanism

```typescript
async function resumeFromCheckpoint(checkpointId: string): Promise<AppState> {
  const checkpoint = await storage.load(`checkpoints/${checkpointId}`);

  return {
    messages: checkpoint.conversationState.messages,
    tokenCount: checkpoint.conversationState.tokenCount,
    fileCache: checkpoint.toolState.fileCache,
    permissions: checkpoint.toolState.permissions,
    resumed: true,
    resumedFrom: checkpointId,
  };
}
```

### Retry Logic

```typescript
async function withRetry<T>(
  operation: () => Promise<T>,
  options: {
    maxAttempts: number;
    backoff: 'linear' | 'exponential';
    initialDelay: number;
  }
): Promise<T> {
  let lastError: Error;

  for (let attempt = 1; attempt <= options.maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;

      if (attempt < options.maxAttempts) {
        const delay = options.backoff === 'exponential'
          ? options.initialDelay * Math.pow(2, attempt - 1)
          : options.initialDelay * attempt;

        await sleep(delay);
      }
    }
  }

  throw lastError;
}
```

## Error Handling

### Error Categories

```typescript
enum ErrorCategory {
  // Retryable
  RateLimited = 'rate_limited',
  NetworkError = 'network_error',
  Timeout = 'timeout',

  // Non-retryable
  ValidationError = 'validation_error',
  PermissionDenied = 'permission_denied',
  NotFound = 'not_found',

  // Fatal
  AuthenticationFailed = 'authentication_failed',
  QuotaExceeded = 'quota_exceeded',
}

function isRetryable(error: Error): boolean {
  const category = categorizeError(error);
  return [
    ErrorCategory.RateLimited,
    ErrorCategory.NetworkError,
    ErrorCategory.Timeout,
  ].includes(category);
}
```

### Graceful Degradation

```typescript
async function executeWithFallback<T>(
  primary: () => Promise<T>,
  fallback: () => Promise<T>,
  shouldFallback: (error: Error) => boolean
): Promise<T> {
  try {
    return await primary();
  } catch (error) {
    if (shouldFallback(error)) {
      console.warn('Primary failed, using fallback:', error.message);
      return await fallback();
    }
    throw error;
  }
}

// Usage: Fall back to cheaper model
const response = await executeWithFallback(
  () => callModel('sonnet', prompt),
  () => callModel('haiku', prompt),
  (error) => error.code === 'rate_limited'
);
```

## Monitoring & Debugging

### Tracing

```typescript
interface Trace {
  traceId: string;
  spans: Span[];
}

interface Span {
  spanId: string;
  parentSpanId?: string;
  operation: string;
  startTime: number;
  endTime?: number;
  attributes: Record<string, any>;
  events: SpanEvent[];
}

function startSpan(operation: string, parentSpanId?: string): Span {
  return {
    spanId: generateId(),
    parentSpanId,
    operation,
    startTime: Date.now(),
    attributes: {},
    events: [],
  };
}
```

### Logging Strategy

```typescript
// Log decision patterns, not conversation contents
const logEntry = {
  timestamp: Date.now(),
  traceId: context.traceId,

  // What happened
  event: 'tool_execution',
  tool: 'Bash',

  // Decision info (safe to log)
  permissionDecision: 'allowed',
  executionTime: 1234,
  resultSize: 5678,

  // NOT logged: actual command, file contents, user messages
};
```

### Metrics

```typescript
const metrics = {
  // Latency
  requestDuration: new Histogram('request_duration_ms'),
  toolExecutionTime: new Histogram('tool_execution_ms'),

  // Throughput
  requestsTotal: new Counter('requests_total'),
  toolExecutionsTotal: new Counter('tool_executions_total'),

  // Errors
  errorsTotal: new Counter('errors_total', ['category']),

  // Business
  tokensUsed: new Counter('tokens_used', ['model']),
  costIncurred: new Counter('cost_usd'),
};
```

### Debugging Agent Failures

```typescript
async function diagnoseFailure(traceId: string): Promise<Diagnosis> {
  const trace = await loadTrace(traceId);

  // Analyze decision patterns
  const decisions = trace.spans
    .filter(s => s.operation === 'permission_check')
    .map(s => ({
      tool: s.attributes.tool,
      decision: s.attributes.decision,
      reason: s.attributes.reason,
    }));

  // Find failure point
  const failedSpan = trace.spans.find(s => s.attributes.error);

  return {
    decisionPattern: decisions,
    failurePoint: failedSpan?.operation,
    failureReason: failedSpan?.attributes.error,
    suggestions: generateSuggestions(trace),
  };
}
```

## Testing

### VCR Pattern (Record/Replay)

```typescript
class VCRRecorder {
  private recordings: Map<string, Recording> = new Map();

  async record(request: APIRequest): Promise<APIResponse> {
    const response = await actualAPI.call(request);

    const recording: Recording = {
      request: sanitize(request),
      response: sanitize(response),
      timestamp: Date.now(),
    };

    this.recordings.set(hashRequest(request), recording);
    return response;
  }

  async replay(request: APIRequest): Promise<APIResponse> {
    const key = hashRequest(request);
    const recording = this.recordings.get(key);

    if (!recording) {
      throw new Error(`No recording found for request: ${key}`);
    }

    return recording.response;
  }
}
```

### Integration Test Setup

```typescript
describe('Agent Integration', () => {
  let agent: Agent;
  let vcr: VCRRecorder;

  beforeEach(async () => {
    vcr = new VCRRecorder();
    agent = new Agent({
      apiClient: vcr.createClient(),
      filesystem: createMockFS(),
    });
  });

  it('should handle multi-step task', async () => {
    const result = await agent.run('Fix the bug in auth.ts');

    expect(result.toolsUsed).toContain('Read');
    expect(result.toolsUsed).toContain('Edit');
    expect(result.success).toBe(true);
  });
});
```

### Deterministic Testing

```typescript
// Fix all sources of randomness
beforeEach(() => {
  // Fixed random
  jest.spyOn(Math, 'random').mockReturnValue(0.5);

  // Fixed time
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2025-01-15T10:00:00Z'));

  // Fixed IDs
  let idCounter = 0;
  jest.spyOn(crypto, 'randomUUID').mockImplementation(
    () => `test-uuid-${++idCounter}`
  );
});
```

## Performance Optimization

### Caching Strategy

```typescript
class AgentCache {
  private fileCache: LRUCache<string, FileContent>;
  private modelCache: LRUCache<string, ModelResponse>;

  constructor() {
    this.fileCache = new LRUCache({
      max: 100,
      ttl: 5 * 60 * 1000, // 5 minutes
    });

    this.modelCache = new LRUCache({
      max: 50,
      ttl: 60 * 1000, // 1 minute
    });
  }

  async getFile(path: string): Promise<FileContent> {
    const cached = this.fileCache.get(path);
    if (cached) return cached;

    const content = await fs.readFile(path);
    this.fileCache.set(path, content);
    return content;
  }
}
```

### Connection Pooling

```typescript
const httpAgent = new Agent({
  keepAlive: true,
  maxSockets: 10,
  maxFreeSockets: 5,
  timeout: 60000,
});

const apiClient = new AnthropicClient({
  httpAgent,
});
```

### Parallel Execution

```typescript
// Execute independent operations in parallel
const [files, gitStatus, config] = await Promise.all([
  glob('**/*.ts'),
  exec('git status'),
  loadConfig(),
]);

// But serialize dependent operations
const content = await readFile(path);
const modified = transform(content);
await writeFile(path, modified);
```

## Security in Production

### Secret Management

```typescript
// Never log secrets
function sanitizeForLogging(obj: any): any {
  const sensitiveKeys = ['apiKey', 'password', 'token', 'secret'];

  return Object.fromEntries(
    Object.entries(obj).map(([key, value]) => {
      if (sensitiveKeys.some(k => key.toLowerCase().includes(k))) {
        return [key, '[REDACTED]'];
      }
      return [key, value];
    })
  );
}
```

### Rate Limiting

```typescript
class RateLimiter {
  private requests: number[] = [];
  private readonly windowMs = 60000;
  private readonly maxRequests = 100;

  canProceed(): boolean {
    const now = Date.now();
    this.requests = this.requests.filter(t => t > now - this.windowMs);

    if (this.requests.length >= this.maxRequests) {
      return false;
    }

    this.requests.push(now);
    return true;
  }
}
```

### Input Validation

```typescript
// Validate at system boundaries
function validateUserInput(input: unknown): ValidatedInput {
  const schema = z.object({
    prompt: z.string().max(100000),
    model: z.enum(['haiku', 'sonnet', 'opus']).optional(),
    maxTokens: z.number().max(8192).optional(),
  });

  return schema.parse(input);
}
```
