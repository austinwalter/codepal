/**
 * Grep tool - searches file contents using regex patterns.
 */

import { Tool, type ToolResult, type JSONSchema } from "./base.ts";
import { glob } from "glob";
import { stat, readFile } from "node:fs/promises";

export class GrepTool extends Tool {
  readonly name = "Grep";

  readonly description = `Search for a regex pattern in file contents.
- Supports full regex syntax
- Case-insensitive by default
- Returns file:line:content format
- Maximum 100 results`;

  readonly inputSchema: JSONSchema = {
    type: "object",
    properties: {
      pattern: {
        type: "string",
        description: "Regex pattern to search for",
      },
      path: {
        type: "string",
        description: "File or directory to search in (defaults to current directory)",
      },
      glob: {
        type: "string",
        description: "Glob pattern to filter files (e.g., '*.py', '**/*.ts')",
      },
      case_sensitive: {
        type: "boolean",
        description: "Whether search is case-sensitive (default: false)",
      },
    },
    required: ["pattern"],
  };

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    const pattern = input.pattern as string;
    const searchPath = (input.path as string) ?? process.cwd();
    const globPattern = (input.glob as string) ?? "**/*";
    const caseSensitive = (input.case_sensitive as boolean) ?? false;

    try {
      // Compile regex
      const flags = caseSensitive ? "" : "i";
      let regex: RegExp;
      try {
        regex = new RegExp(pattern, flags);
      } catch (err) {
        return this.error(`Invalid regex pattern: ${err}`);
      }

      // Get files to search
      const pathStats = await stat(searchPath).catch(() => null);
      if (!pathStats) {
        return this.error(`Path not found: ${searchPath}`);
      }

      let filesToSearch: string[];
      if (pathStats.isFile()) {
        filesToSearch = [searchPath];
      } else {
        filesToSearch = await glob(globPattern, {
          cwd: searchPath,
          absolute: true,
          nodir: true,
        });
      }

      // Search files
      const results: string[] = [];
      const maxResults = 100;
      let filesSearched = 0;
      let filesWithMatches = 0;

      for (const filePath of filesToSearch) {
        if (results.length >= maxResults) break;

        try {
          const content = await readFile(filePath, "utf-8");
          const lines = content.split("\n");
          let fileHasMatch = false;

          for (let lineNum = 0; lineNum < lines.length; lineNum++) {
            if (results.length >= maxResults) break;

            const line = lines[lineNum]!;
            if (regex.test(line)) {
              if (!fileHasMatch) {
                filesWithMatches++;
                fileHasMatch = true;
              }

              // Truncate long lines
              const displayLine =
                line.length > 200 ? line.slice(0, 200) + "..." : line;
              results.push(`${filePath}:${lineNum + 1}: ${displayLine}`);
            }
          }

          filesSearched++;
        } catch {
          // Skip binary or unreadable files
          continue;
        }
      }

      if (results.length === 0) {
        return this.success(
          `No matches found in ${filesSearched} files searched`
        );
      }

      let summary = `Found ${results.length} matches in ${filesWithMatches} files`;
      if (results.length >= maxResults) {
        summary += ` (showing first ${maxResults})`;
      }

      return this.success(`${summary}\n\n${results.join("\n")}`);
    } catch (err) {
      return this.error(`Search: ${err}`);
    }
  }
}
