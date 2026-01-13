# Security & Permissions

Implementing safe tool execution in an AI coding agent.

## Permission Model

### Three-Tier Decisions

```typescript
type PermissionDecision = 'allow' | 'deny' | 'ask';
```

| Decision | Behavior |
|----------|----------|
| `allow` | Execute immediately, no prompt |
| `deny` | Return error, block execution |
| `ask` | Show confirmation dialog to user |

### Permission Sources (Priority Order)

1. **Command-line arguments** - Highest priority
2. **Session permissions** - Granted during session
3. **Project configuration** - `.claude/settings.json`
4. **User configuration** - `~/.config/claude/settings.json`
5. **Default rules** - Built-in safety defaults

### Permission Configuration

```json
{
  "permissions": {
    "allow": [
      "Read",
      "Glob",
      "Grep"
    ],
    "deny": [
      "Bash(rm -rf *)",
      "Write(.env)"
    ],
    "ask": [
      "Bash",
      "Write",
      "Edit"
    ]
  }
}
```

## Permission Checking

### Implementation

```typescript
async function checkPermission(
  tool: Tool,
  input: Input,
  context: Context
): Promise<PermissionResult> {

  // 1. Check if explicitly denied
  if (isDenied(tool, input, context.config)) {
    return { decision: 'deny', reason: 'Blocked by configuration' };
  }

  // 2. Check if explicitly allowed
  if (isAllowed(tool, input, context.config)) {
    return { decision: 'allow' };
  }

  // 3. Check session permissions
  const sessionPerm = context.sessionPermissions.check(tool, input);
  if (sessionPerm) {
    return { decision: sessionPerm };
  }

  // 4. Read-only tools may auto-allow
  if (tool.isReadOnly(input) && context.config.allowReadOnly) {
    return { decision: 'allow' };
  }

  // 5. Default to ask
  return { decision: 'ask' };
}
```

### User Confirmation Dialog

```typescript
interface ConfirmationDialog {
  title: string;           // Tool name
  description: string;     // What it will do
  input: object;          // Tool parameters
  risk: 'low' | 'medium' | 'high';
  options: [
    { label: 'Allow once', value: 'once' },
    { label: 'Allow for session', value: 'session' },
    { label: 'Always allow', value: 'always' },
    { label: 'Deny', value: 'deny' },
  ];
}
```

### Session Permission Storage

```typescript
class SessionPermissions {
  private grants: Map<string, PermissionGrant> = new Map();

  grant(tool: string, pattern: string, duration: 'once' | 'session' | 'always') {
    const key = `${tool}:${pattern}`;
    this.grants.set(key, { tool, pattern, duration, grantedAt: Date.now() });
  }

  check(tool: Tool, input: Input): PermissionDecision | null {
    for (const [key, grant] of this.grants) {
      if (this.matches(grant, tool, input)) {
        if (grant.duration === 'once') {
          this.grants.delete(key);
        }
        return 'allow';
      }
    }
    return null;
  }
}
```

## Bash Security

### Command Validation Pipeline

Every bash command goes through two LLM validation passes:

```
Command Input
    │
    ▼
┌─────────────────────────────────────────┐
│  Pass 1: Command Prefix Detection       │
│  (Haiku - fast, cheap)                  │
│                                         │
│  Detects:                               │
│  - Command substitution: $(...)         │
│  - Backtick execution: `...`            │
│  - Pipe injection: | malicious          │
│  - Semicolon chaining: ; rm -rf         │
└─────────────────┬───────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────┐
│  Pass 2: File Path Extraction           │
│  (Haiku - fast, cheap)                  │
│                                         │
│  Extracts:                              │
│  - Files that will be read              │
│  - Files that will be written           │
│  - Directories affected                 │
└─────────────────┬───────────────────────┘
                  │
                  ▼
            Permission Check
```

### Injection Detection

```typescript
const INJECTION_PATTERNS = [
  /\$\([^)]+\)/,           // $(command)
  /`[^`]+`/,               // `command`
  /;\s*\w+/,               // ; command
  /\|\s*\w+/,              // | command
  /&&\s*\w+/,              // && command
  /\|\|\s*\w+/,            // || command
];

function detectInjection(command: string): boolean {
  return INJECTION_PATTERNS.some(pattern => pattern.test(command));
}
```

### Detection Examples

```
git diff $(pwd)        → command_injection_detected
git status`ls`         → command_injection_detected
cat file; rm -rf /     → command_injection_detected
echo "safe"            → allowed
ls -la                 → allowed
```

### Sandbox Mode

Network-restricted execution environment:

```typescript
interface SandboxConfig {
  networkAccess: boolean;      // Default: false
  filesystemAccess: 'read' | 'write' | 'full';
  allowedCommands: string[];   // Whitelist
  deniedCommands: string[];    // Blacklist
  timeout: number;             // Max execution time
}

async function executeInSandbox(command: string, config: SandboxConfig) {
  if (!config.networkAccess) {
    // Block network syscalls
  }

  if (config.deniedCommands.some(c => command.includes(c))) {
    throw new Error('Command blocked by sandbox policy');
  }

  // Execute with restrictions
  return await exec(command, {
    timeout: config.timeout,
    env: sanitizedEnv,
  });
}
```

### Sandbox Failure Handling

```typescript
// Annotate stderr with sandbox information
if (sandboxFailed) {
  result.stderr += '\n[Sandbox: Network access was blocked]';
}
```

## File Operation Security

### Write Protection

```typescript
async function validateWrite(path: string, context: Context): Promise<ValidationResult> {
  // 1. Must have read the file first (prevents blind overwrites)
  if (!context.readFileState.has(path)) {
    return {
      valid: false,
      error: 'Must read file before writing. Use Read tool first.'
    };
  }

  // 2. Check if file modified externally
  const lastRead = context.readFileState.get(path);
  const currentMtime = await fs.stat(path).then(s => s.mtimeMs);

  if (currentMtime > lastRead.timestamp) {
    return {
      valid: false,
      error: 'File was modified externally since last read. Read again to confirm.',
    };
  }

  return { valid: true };
}
```

### Sensitive File Detection

```typescript
const SENSITIVE_PATTERNS = [
  /\.env$/,
  /\.env\.\w+$/,
  /credentials\.json$/,
  /secrets?\.\w+$/,
  /\.pem$/,
  /\.key$/,
  /id_rsa/,
  /\.ssh\/config$/,
];

function isSensitiveFile(path: string): boolean {
  return SENSITIVE_PATTERNS.some(pattern => pattern.test(path));
}

// Block or warn for sensitive files
if (isSensitiveFile(path)) {
  return {
    decision: 'deny',
    reason: 'Cannot modify sensitive file. This appears to contain secrets.',
  };
}
```

### Path Validation

```typescript
function validatePath(path: string, workingDir: string): ValidationResult {
  // Must be absolute
  if (!path.startsWith('/')) {
    return { valid: false, error: 'Path must be absolute' };
  }

  // Resolve symlinks and normalize
  const resolved = fs.realpathSync(path);

  // Check for directory traversal
  if (resolved.includes('..')) {
    return { valid: false, error: 'Path traversal detected' };
  }

  // Optional: Restrict to working directory
  if (!resolved.startsWith(workingDir)) {
    return { valid: false, error: 'Path outside working directory' };
  }

  return { valid: true, resolved };
}
```

## Hook-Based Security

### Pre-Tool Hooks

```json
{
  "PreToolUse": [
    {
      "matcher": "Bash",
      "hooks": [{
        "type": "command",
        "command": "bash ./scripts/validate-bash.sh",
        "timeout": 5
      }]
    },
    {
      "matcher": "Write|Edit",
      "hooks": [{
        "type": "prompt",
        "prompt": "Check if this file modification could introduce security vulnerabilities"
      }]
    }
  ]
}
```

### Hook Output Format

```typescript
interface HookOutput {
  decision: 'allow' | 'deny' | 'ask';
  reason?: string;
  updatedInput?: object;      // Modified tool input
  systemMessage?: string;     // Add to context
}
```

### Security Validation Hook Example

```bash
#!/bin/bash
# validate-bash.sh

COMMAND="$1"

# Check for dangerous patterns
if echo "$COMMAND" | grep -qE "(rm -rf|mkfs|dd if=|chmod 777|curl.*\|.*sh)"; then
  echo '{"decision": "deny", "reason": "Potentially destructive command detected"}'
  exit 0
fi

# Check for secrets in command
if echo "$COMMAND" | grep -qiE "(password|api.?key|secret|token)="; then
  echo '{"decision": "deny", "reason": "Command may expose secrets"}'
  exit 0
fi

echo '{"decision": "allow"}'
```

## Defense in Depth

### Multiple Validation Layers

```
User Input
    │
    ▼
┌─────────────────┐
│ Input Sanitize  │ ── Basic validation, type checking
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Schema Validate │ ── Zod schema validation
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Custom Validate │ ── Tool-specific rules
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Pre-Hooks       │ ── External validation
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Permission Check│ ── User consent
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ LLM Validation  │ ── AI-based security check
└────────┬────────┘
         │
         ▼
       Execute
```

### Principle of Least Privilege

```typescript
// Tools declare minimum required permissions
interface ToolPermissions {
  filesystem: 'none' | 'read' | 'write';
  network: boolean;
  shell: boolean;
  subprocesses: boolean;
}

const ReadToolPermissions: ToolPermissions = {
  filesystem: 'read',
  network: false,
  shell: false,
  subprocesses: false,
};
```

### Audit Logging

```typescript
function logToolExecution(event: ToolEvent) {
  const entry = {
    timestamp: Date.now(),
    tool: event.tool.name,
    input: sanitizeForLog(event.input),
    decision: event.permissionDecision,
    result: event.success ? 'success' : 'error',
    duration: event.duration,
  };

  auditLog.append(entry);
}
```
