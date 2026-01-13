/**
 * Edit tool - edits files using exact string replacement.
 */

import { Tool, type ToolResult, type JSONSchema } from "./base.ts";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createTwoFilesPatch } from "diff";

export class EditTool extends Tool {
  readonly name = "Edit";

  readonly description = `Edit a file using exact string replacement.
- The old_string must appear exactly once in the file
- If old_string is not found or appears multiple times, the edit will fail
- Returns the changes as a unified diff`;

  readonly inputSchema: JSONSchema = {
    type: "object",
    properties: {
      file_path: {
        type: "string",
        description: "The absolute path to the file to edit",
      },
      old_string: {
        type: "string",
        description: "The exact text to search for and replace",
      },
      new_string: {
        type: "string",
        description: "The text to replace with",
      },
    },
    required: ["file_path", "old_string", "new_string"],
  };

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    const filePath = input.file_path as string;
    const oldString = input.old_string as string;
    const newString = input.new_string as string;

    // Check if file exists
    if (!existsSync(filePath)) {
      return this.error(`File not found: ${filePath}`);
    }

    try {
      const content = readFileSync(filePath, "utf-8");

      // Check if old_string exists
      if (!content.includes(oldString)) {
        return this.error(
          "old_string not found in file. Use Read tool to see exact file contents."
        );
      }

      // Count occurrences
      const count = content.split(oldString).length - 1;
      if (count > 1) {
        return this.error(
          `old_string found ${count} times in file. Provide more context to make it unique.`
        );
      }

      // Perform replacement
      const newContent = content.replace(oldString, newString);

      // Write the file
      writeFileSync(filePath, newContent);

      // Generate unified diff
      const fileName = filePath.split("/").pop() ?? filePath;
      const diff = createTwoFilesPatch(
        `a/${fileName}`,
        `b/${fileName}`,
        content,
        newContent,
        "",
        ""
      );

      return this.success(`Successfully edited ${filePath}`, {
        diff,
        file_path: filePath,
      });
    } catch (err) {
      if (err instanceof Error) {
        if (err.message.includes("EACCES") || err.message.includes("Permission denied")) {
          return this.error(`Permission denied: ${filePath}`);
        }
      }
      return this.error(`Editing file: ${err}`);
    }
  }
}
