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

/** Image content block for multimodal tool results */
export interface ImageContent {
  type: "image";
  source: {
    type: "base64";
    media_type: "image/jpeg" | "image/png" | "image/gif" | "image/webp";
    data: string;
  };
}

/** Text content block for multimodal tool results */
export interface TextContent {
  type: "text";
  text: string;
}

/** Document content block for PDFs */
export interface DocumentContent {
  type: "document";
  source: {
    type: "base64";
    media_type: "application/pdf";
    data: string;
  };
  title?: string;
}

/** Content that can be returned from tools */
export type ToolResultContent = string | Array<ImageContent | TextContent | DocumentContent>;

export interface ToolResult {
  /** The result content - string for text, array for multimodal */
  content: ToolResultContent;
  /** Whether the tool execution resulted in an error */
  isError: boolean;
  /** Optional metadata (e.g., diffs for Edit tool) */
  metadata?: Record<string, unknown>;
}

/** Callback for streaming tool output */
export type ToolOutputCallback = (output: string, stream: "stdout" | "stderr") => void;

/** Options passed to tool execution */
export interface ToolExecuteOptions {
  /** Callback for streaming output (for tools that support it) */
  onOutput?: ToolOutputCallback;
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
  execute(input: Record<string, unknown>, options?: ToolExecuteOptions): Promise<ToolResult>;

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

  abstract execute(input: Record<string, unknown>, options?: ToolExecuteOptions): Promise<ToolResult>;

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
  protected success(content: ToolResultContent, metadata?: Record<string, unknown>): ToolResult {
    return { content, isError: false, metadata };
  }

  /**
   * Helper to create an error result.
   */
  protected error(message: string): ToolResult {
    return { content: `Error: ${message}`, isError: true };
  }
}
