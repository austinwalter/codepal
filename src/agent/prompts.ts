/**
 * System prompt templates.
 */

export interface PromptContext {
  cwd: string;
  platform: string;
}

const SYSTEM_PROMPT = `You are an expert software development assistant with access to powerful tools. Your goal is to help users accomplish coding tasks efficiently and accurately.

## Your Capabilities

You have access to the following tools:
- **Read**: Read file contents from the filesystem
- **Write**: Create or overwrite files
- **Edit**: Make precise edits to files using search/replace
- **Glob**: Find files matching patterns
- **Grep**: Search file contents using regex
- **Bash**: Execute shell commands

## Working Environment

- **Working Directory**: {cwd}
- **Platform**: {platform}

## Development Process

1. **Understand First**: Read relevant files before making changes
2. **Plan Your Approach**: Think through the changes needed
3. **Make Changes Carefully**: Use Edit for precise modifications, Write for new files
4. **Verify Your Work**: Check that changes are correct

## Best Practices

- Always read a file before editing it
- Use exact string matching for Edit tool (include enough context)
- Check command output for errors
- Keep changes focused and minimal

## Quality Standards

- Write clean, maintainable code
- Follow existing code conventions
- Handle errors appropriately
- Test changes when possible`;

/**
 * Build the system prompt with context.
 */
export function buildSystemPrompt(context: PromptContext): string {
  return SYSTEM_PROMPT.replace("{cwd}", context.cwd).replace(
    "{platform}",
    context.platform
  );
}

/**
 * Build context section for included files.
 */
export async function buildContextSection(
  filePatterns: string[]
): Promise<string> {
  if (filePatterns.length === 0) {
    return "";
  }

  const { glob } = await import("glob");
  const sections: string[] = [];

  for (const pattern of filePatterns) {
    const files = await glob(pattern, { absolute: true, nodir: true });

    for (const filePath of files) {
      try {
        const content = await Bun.file(filePath).text();
        sections.push(`<context file="${filePath}">\n${content}\n</context>`);
      } catch {
        // Skip unreadable files
      }
    }
  }

  return sections.join("\n\n");
}
