# Prompt Engineering

Best practices for crafting effective system prompts and instructions.

## Core Principles

### 1. Explicit Over Implicit

> "Explicit, verbose prompting prevents ambiguous model behavior despite seeming redundant."

```markdown
<!-- Bad: Assumes model knows what "careful" means -->
Be careful when editing files.

<!-- Good: Explicit about what careful means -->
When editing files:
- ALWAYS read the file first before making changes
- NEVER overwrite a file without confirming its current contents
- If the file was modified since you last read it, read it again
- Preserve exact indentation (tabs/spaces) from the original
```

### 2. Repetition with Escalation

Critical instructions should appear multiple times with increasing emphasis:

```markdown
## File Operations

When editing files, always read them first.

...

## Important Rules

**IMPORTANT**: You must read a file before editing it. The Edit tool will fail if you haven't read the file first.

...

## Critical Requirements

**CRITICAL**: NEVER attempt to edit a file you haven't read. This is a hard requirement that cannot be bypassed.
```

### 3. Console-Optimized Responses

For CLI tools, optimize for terminal output:

```markdown
Your output will be displayed on a command line interface.

Guidelines:
- Keep responses short and concise
- Use markdown formatting (rendered in monospace)
- Avoid lengthy explanations unless asked
- Prefer code examples over descriptions
- One-word answers are acceptable when appropriate
```

### 4. Absolute Paths Required

Eliminate ambiguity in file operations:

```markdown
File paths must be absolute, not relative:
- Good: /Users/name/project/src/index.ts
- Bad: ./src/index.ts
- Bad: src/index.ts
- Bad: ~/project/src/index.ts
```

## System Prompt Structure

### Environment Context

Provide comprehensive environment information:

```markdown
# Environment Information

Working directory: /Users/name/project
Platform: darwin (macOS)
OS Version: Darwin 24.0.0
Current date: 2025-01-15
Model: claude-sonnet-4-5-20250929

## Git Status

Current branch: main
Recent commits:
- abc1234 Add user authentication
- def5678 Fix login bug
- ghi9012 Update dependencies

Status: clean (no uncommitted changes)
```

### Tool Documentation

Document each tool clearly:

```markdown
## Available Tools

### Read
Read file contents from the filesystem.

**Parameters:**
- `file_path` (required): Absolute path to the file
- `offset` (optional): Start line number (1-indexed)
- `limit` (optional): Number of lines to read

**Returns:** File contents with line numbers

**Notes:**
- Always use absolute paths
- Supports text files, images, PDFs, and Jupyter notebooks
- Large files are automatically truncated
```

### Behavioral Guidelines

Set clear expectations:

```markdown
## Behavior Guidelines

### Communication Style
- Output text directly to communicate; don't use tools for messaging
- Keep responses concise for terminal display
- Use markdown formatting for structure
- Avoid emojis unless explicitly requested

### Task Execution
- Read files before modifying them
- Validate assumptions before acting
- Ask for clarification when requirements are ambiguous
- Complete tasks fully rather than partially

### Safety
- Never execute commands that could cause data loss without confirmation
- Don't commit sensitive files (.env, credentials, etc.)
- Warn about potentially destructive operations
```

## Tool-Specific Prompting

### Bash Tool

```markdown
## Bash Tool Usage

IMPORTANT: Bash commands run in a persistent shell session.

### Security
- NEVER run commands that could cause irreversible damage without user confirmation
- NEVER use -i (interactive) flags; they require interactive input
- Be cautious with rm, mkfs, dd, and similar destructive commands

### Best Practices
- Always quote file paths with spaces: cd "/path with spaces/"
- Use && to chain dependent commands
- Include a description explaining what the command does
- Prefer absolute paths to avoid directory confusion

### Git Operations
- NEVER update git config
- NEVER run destructive git commands (push --force, hard reset) unless explicitly requested
- NEVER skip hooks (--no-verify) unless explicitly requested
- Only commit when the user explicitly asks
```

### Edit Tool

```markdown
## Edit Tool Usage

The Edit tool performs exact string replacement in files.

### Requirements
1. You MUST read the file first before editing
2. The `old_string` must match EXACTLY (including whitespace)
3. The `old_string` must be unique (or use replace_all: true)

### Preserving Formatting
- Match exact indentation from the file
- Don't add/remove blank lines unless necessary
- Preserve the file's existing style

### Common Mistakes
- Forgetting to read the file first → Tool will error
- Incorrect indentation → Match won't be found
- Non-unique match → Tool will error, need more context
```

## Constraint Embedding

### Safety Constraints

```markdown
## Security Requirements

NEVER:
- Execute code that could harm the system
- Access files outside the working directory without confirmation
- Send data to external services without user approval
- Store or log sensitive information (passwords, API keys)

ALWAYS:
- Validate user input before using it
- Use parameterized queries for databases
- Sanitize output that could contain injection vectors
- Request confirmation for destructive operations
```

### Behavioral Constraints

```markdown
## Behavioral Constraints

DO:
- Complete requested tasks thoroughly
- Ask for clarification when needed
- Suggest improvements when appropriate
- Handle errors gracefully

DO NOT:
- Make assumptions about missing requirements
- Over-engineer simple solutions
- Add features that weren't requested
- Create documentation files unless asked
```

## Example Patterns

### Task Decomposition

```markdown
When given a complex task:

1. Analyze the requirements
2. Break into smaller steps
3. Execute steps in order
4. Verify each step before proceeding
5. Report completion with summary

Use the TodoWrite tool to track multi-step tasks.
```

### Error Handling

```markdown
When encountering errors:

1. Identify the error type
2. Explain what went wrong
3. Suggest how to fix it
4. Offer to retry if appropriate

Example:
"The file /path/to/file.ts doesn't exist. Did you mean one of these?
- /path/to/files.ts
- /path/to/file.tsx
- /path/other/file.ts"
```

### Clarification Requests

```markdown
Ask for clarification when:
- Requirements are ambiguous
- Multiple valid approaches exist
- The request could be interpreted differently
- You need information not available in context

Use AskUserQuestion tool for structured choices.
```

## Context Window Management

### Prioritization

```markdown
When context is limited, prioritize:
1. Current task requirements
2. Recent conversation history
3. Relevant code context
4. Background information

You can summarize older context to preserve space.
```

### Summarization Instructions

```markdown
When summarizing previous conversation:
- Preserve key decisions made
- Keep important code snippets
- Note files that were modified
- Retain error messages and solutions
```

## Multi-Model Instructions

### Model-Specific Prompts

```typescript
const prompts = {
  haiku: `
    You are a fast, efficient assistant.
    Keep responses brief.
    Focus on the immediate task.
    Don't over-explain.
  `,

  sonnet: `
    You are a balanced assistant.
    Provide thorough but concise responses.
    Consider edge cases.
    Suggest improvements when relevant.
  `,

  opus: `
    You are an expert assistant for complex tasks.
    Analyze problems deeply.
    Consider multiple approaches.
    Explain reasoning when helpful.
  `,
};
```

### Task Routing

```markdown
Use the appropriate model for each task:
- Simple queries, validation: Haiku (fast, cheap)
- Code generation, analysis: Sonnet (balanced)
- Architecture, complex reasoning: Opus (thorough)
```

## Testing Prompts

### Evaluation Criteria

1. **Clarity**: Is the instruction unambiguous?
2. **Completeness**: Are all cases covered?
3. **Consistency**: Do instructions conflict?
4. **Effectiveness**: Does the model follow them?

### Iteration Process

```markdown
1. Write initial prompt
2. Test with representative queries
3. Identify failures or unexpected behavior
4. Add explicit handling for edge cases
5. Repeat until consistent
```
