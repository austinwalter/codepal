/**
 * Base tool interface and types for Codepal tools.
 */

export interface JSONSchema {
  type: string;
  properties?: Record<string, JSONSchema & { description?: string }>;
  required?: string[];
  description?: string;
  items?: JSONSchema;
  enum?: string[];
  default?: unknown;
}

export interface ToolResult {
  /** The result content - usually a string, can be structured */
  content: string;
  /** Whether the tool execution resulted in an error */
  isError: boolean;
  /** Optional metadata (e.g., diffs for Edit tool) */
  metadata?: Record<string, unknown>;
}

export interface ToolDefinition {
  name: string;
  description: string;
  input_schema: JSONSchema;
}

/**
 * Base interface for all tools.
 */
export interface BaseTool {
  /** Unique tool name (must match ^[a-zA-Z0-9_-]{1,64}$) */
  readonly name: string;
  /** Detailed description of tool behavior */
  readonly description: string;
  /** JSON Schema for tool parameters */
  readonly inputSchema: JSONSchema;

  /**
   * Execute the tool with the given input parameters.
   */
  execute(input: Record<string, unknown>): Promise<ToolResult>;

  /**
   * Convert to Anthropic API tool format.
   */
  toAPIFormat(): ToolDefinition;
}

/**
 * Abstract base class for tools.
 * Provides default toAPIFormat implementation.
 */
export abstract class Tool implements BaseTool {
  abstract readonly name: string;
  abstract readonly description: string;
  abstract readonly inputSchema: JSONSchema;

  abstract execute(input: Record<string, unknown>): Promise<ToolResult>;

  toAPIFormat(): ToolDefinition {
    return {
      name: this.name,
      description: this.description,
      input_schema: this.inputSchema,
    };
  }

  /**
   * Helper to create a successful result.
   */
  protected success(content: string, metadata?: Record<string, unknown>): ToolResult {
    return { content, isError: false, metadata };
  }

  /**
   * Helper to create an error result.
   */
  protected error(message: string): ToolResult {
    return { content: `Error: ${message}`, isError: true };
  }
}
