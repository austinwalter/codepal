/**
 * Tool registry for managing and executing tools.
 */

import type { BaseTool, ToolResult, ToolDefinition, ToolExecuteOptions } from "./base.ts";

export class ToolRegistry {
  private tools: Map<string, BaseTool> = new Map();

  /**
   * Register a tool. Throws if tool name is already registered.
   */
  register(tool: BaseTool): void {
    if (this.tools.has(tool.name)) {
      throw new Error(`Tool '${tool.name}' already registered`);
    }
    this.tools.set(tool.name, tool);
  }

  /**
   * Get a tool by name.
   */
  get(name: string): BaseTool | undefined {
    return this.tools.get(name);
  }

  /**
   * Check if a tool is registered.
   */
  has(name: string): boolean {
    return this.tools.has(name);
  }

  /**
   * Get all tool definitions in Anthropic API format.
   */
  getAllDefinitions(): ToolDefinition[] {
    return Array.from(this.tools.values()).map((tool) => tool.toAPIFormat());
  }

  /**
   * Execute a tool by name.
   * Handles dry-run mode for write operations.
   */
  async execute(
    name: string,
    input: Record<string, unknown>,
    options?: { dryRun?: boolean; executeOptions?: ToolExecuteOptions }
  ): Promise<ToolResult> {
    const tool = this.tools.get(name);
    const dryRun = options?.dryRun ?? false;

    if (!tool) {
      return {
        content: `Error: Unknown tool '${name}'`,
        isError: true,
      };
    }

    // Dry run mode for write operations
    if (dryRun && ["Write", "Edit", "Bash"].includes(name)) {
      const paramsStr = Object.entries(input)
        .map(([k, v]) => `${k}=${JSON.stringify(v).slice(0, 50)}`)
        .join(", ");
      return {
        content: `[DRY RUN] Would execute ${name}(${paramsStr})`,
        isError: false,
        metadata: { dryRun: true },
      };
    }

    try {
      return await tool.execute(input, options?.executeOptions);
    } catch (error) {
      return {
        content: `Error executing ${name}: ${error}`,
        isError: true,
      };
    }
  }

  /**
   * Get the number of registered tools.
   */
  get size(): number {
    return this.tools.size;
  }

  /**
   * Get all tool names.
   */
  get names(): string[] {
    return Array.from(this.tools.keys());
  }
}

/**
 * Options for creating the default registry.
 */
export interface RegistryOptions {
  /** Default timeout for Bash commands in milliseconds */
  bashTimeoutMs?: number;
  /** Whitelist of allowed tool names */
  allowedTools?: string[];
  /** Blacklist of disallowed tool names */
  disallowedTools?: string[];
}

/**
 * Create a registry with all default tools.
 */
export async function createDefaultRegistry(
  options: RegistryOptions = {}
): Promise<ToolRegistry> {
  const { bashTimeoutMs = 120000, allowedTools, disallowedTools } = options;

  const registry = new ToolRegistry();

  // Dynamically import tools to allow tree shaking
  const [
    { ReadTool },
    { WriteTool },
    { EditTool },
    { GlobTool },
    { GrepTool },
    { BashTool },
    { TaskTool },
    { TodoWriteTool },
    { WebFetchTool },
    { WebSearchTool },
    { AskUserQuestionTool },
  ] = await Promise.all([
    import("./read.ts"),
    import("./write.ts"),
    import("./edit.ts"),
    import("./glob.ts"),
    import("./grep.ts"),
    import("./bash.ts"),
    import("./task.ts"),
    import("./todo-write.ts"),
    import("./web-fetch.ts"),
    import("./web-search.ts"),
    import("./ask-user-question.ts"),
  ]);

  const allTools: Record<string, BaseTool> = {
    Read: new ReadTool(),
    Write: new WriteTool(),
    Edit: new EditTool(),
    Glob: new GlobTool(),
    Grep: new GrepTool(),
    Bash: new BashTool({ timeoutMs: bashTimeoutMs }),
    Task: new TaskTool(),
    TodoWrite: new TodoWriteTool(),
    WebFetch: new WebFetchTool(),
    WebSearch: new WebSearchTool(),
    AskUserQuestion: new AskUserQuestionTool(),
  };

  for (const [name, tool] of Object.entries(allTools)) {
    // Skip if not in allowed list
    if (allowedTools && !allowedTools.includes(name)) {
      continue;
    }
    // Skip if in disallowed list
    if (disallowedTools && disallowedTools.includes(name)) {
      continue;
    }
    registry.register(tool);
  }

  return registry;
}
