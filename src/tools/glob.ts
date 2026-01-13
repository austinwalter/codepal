/**
 * Glob tool - finds files using glob patterns.
 */

import { Tool, type ToolResult, type JSONSchema } from "./base.ts";
import { glob } from "glob";
import { stat } from "node:fs/promises";

export class GlobTool extends Tool {
  readonly name = "Glob";

  readonly description = `Find files matching a glob pattern.
- Supports recursive patterns with **
- Returns only files (not directories)
- Results sorted by modification time (newest first)
- Maximum 100 results`;

  readonly inputSchema: JSONSchema = {
    type: "object",
    properties: {
      pattern: {
        type: "string",
        description: "Glob pattern to match files (e.g., '**/*.py')",
      },
      path: {
        type: "string",
        description: "Directory to search in (defaults to current directory)",
      },
    },
    required: ["pattern"],
  };

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    const pattern = input.pattern as string;
    const basePath = (input.path as string) ?? process.cwd();

    try {
      // Check if path exists
      const baseStats = await stat(basePath).catch(() => null);
      if (!baseStats) {
        return this.error(`Directory not found: ${basePath}`);
      }
      if (!baseStats.isDirectory()) {
        return this.error(`Not a directory: ${basePath}`);
      }

      // Find matching files
      const matches = await glob(pattern, {
        cwd: basePath,
        absolute: true,
        nodir: true, // Only return files
      });

      if (matches.length === 0) {
        return this.success("No files found matching pattern");
      }

      // Get modification times for sorting
      const filesWithMtime = await Promise.all(
        matches.map(async (filePath) => {
          try {
            const stats = await stat(filePath);
            return { path: filePath, mtime: stats.mtimeMs };
          } catch {
            return { path: filePath, mtime: 0 };
          }
        })
      );

      // Sort by modification time (newest first)
      filesWithMtime.sort((a, b) => b.mtime - a.mtime);

      const sortedPaths = filesWithMtime.map((f) => f.path);

      // Limit results
      const maxResults = 100;
      if (sortedPaths.length > maxResults) {
        const result = sortedPaths.slice(0, maxResults).join("\n");
        return this.success(
          `${result}\n\n... and ${sortedPaths.length - maxResults} more files`
        );
      }

      return this.success(sortedPaths.join("\n"));
    } catch (err) {
      return this.error(`Glob search: ${err}`);
    }
  }
}
