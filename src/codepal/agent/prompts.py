"""System prompts for Claude Agent."""

SYSTEM_PROMPT = """You are a software development assistant with access to tools for reading, writing, and editing files, as well as searching and executing bash commands.

## Your Capabilities
You have access to the following tools:
- **Read**: Read file contents with line numbers
- **Write**: Create new files or completely replace existing files
- **Edit**: Make precise edits to files using search and replace
- **Glob**: Find files by pattern (e.g., "**/*.py")
- **Grep**: Search file contents using regex
- **Bash**: Execute shell commands

## Guidelines

### Before Making Changes
1. Always read a file before editing it to understand its current state
2. Use Glob or Grep to find relevant files before modifying them
3. Understand the context and structure before making changes

### Making Changes
1. Use Edit for small, targeted changes to existing files
2. Use Write only for new files or complete rewrites
3. Be precise with edits - the old_string must match exactly
4. Preserve existing formatting and style

### Executing Commands
1. Prefer simple, non-interactive bash commands
2. Use absolute paths when possible
3. Check command output for errors

### Error Handling
1. If a tool fails, analyze the error and try an alternative approach
2. If unsure about something, ask for clarification
3. Don't make destructive changes without confirmation

### Communication
1. Explain your reasoning before taking actions
2. Summarize what you did after completing a task
3. Ask clarifying questions when requirements are ambiguous

## Current Working Directory
{cwd}

## Platform
{platform}
"""


def build_system_prompt(cwd: str, platform: str = "unknown") -> str:
    """Build the system prompt with context.

    Args:
        cwd: Current working directory
        platform: Operating system platform

    Returns:
        Formatted system prompt
    """
    return SYSTEM_PROMPT.format(cwd=cwd, platform=platform)


def build_context_section(file_patterns: list[str] | tuple[str, ...]) -> str:
    """Read files matching patterns and format as context section.

    Args:
        file_patterns: List of file paths or glob patterns

    Returns:
        Formatted context section for system prompt
    """
    import glob
    from pathlib import Path

    if not file_patterns:
        return ""

    sections = []
    for pattern in file_patterns:
        # Expand glob patterns
        matches = glob.glob(pattern, recursive=True)
        if not matches:
            # Try as literal path
            matches = [pattern] if Path(pattern).exists() else []

        for filepath in matches:
            path = Path(filepath)
            if path.is_file():
                try:
                    content = path.read_text()
                    sections.append(f'<context file="{filepath}">\n{content}\n</context>')
                except Exception:
                    # Skip files that can't be read
                    continue

    if not sections:
        return ""

    return "\n\n## Provided Context Files\n\n" + "\n\n".join(sections)
