/**
 * Write tool - creates or overwrites files.
 */

import { Tool, type ToolResult, type JSONSchema } from "./base.ts";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export class WriteTool extends Tool {
  readonly name = "Write";

  readonly description = `Write content to a file. Creates the file if it doesn't exist, overwrites if it does.
- Automatically creates parent directories
- Returns byte count written`;

  readonly inputSchema: JSONSchema = {
    type: "object",
    properties: {
      file_path: {
        type: "string",
        description: "The absolute path to the file to write",
      },
      content: {
        type: "string",
        description: "The content to write to the file",
      },
    },
    required: ["file_path", "content"],
  };

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    const filePath = input.file_path as string;
    const content = input.content as string;

    try {
      // Create parent directories if needed
      const dir = dirname(filePath);
      mkdirSync(dir, { recursive: true });

      // Write the file
      writeFileSync(filePath, content);

      const bytes = Buffer.byteLength(content, "utf8");
      return this.success(`Successfully wrote ${bytes} bytes to ${filePath}`);
    } catch (err) {
      if (err instanceof Error) {
        if (err.message.includes("EACCES") || err.message.includes("Permission denied")) {
          return this.error(`Permission denied: ${filePath}`);
        }
        if (err.message.includes("EISDIR") || err.message.includes("Is a directory")) {
          return this.error(`Path is a directory: ${filePath}`);
        }
      }
      return this.error(`Writing file: ${err}`);
    }
  }
}
