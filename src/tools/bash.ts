/**
 * Bash tool - executes shell commands.
 */

import { Tool, type ToolResult, type JSONSchema } from "./base.ts";
import { spawn } from "node:child_process";

export class BashTool extends Tool {
  readonly name = "Bash";

  readonly description = `Execute a bash command.
- Default timeout: 2 minutes (120000ms)
- Maximum timeout: 10 minutes (600000ms)
- Captures stdout and stderr
- Output truncated at 30000 characters`;

  readonly inputSchema: JSONSchema = {
    type: "object",
    properties: {
      command: {
        type: "string",
        description: "The bash command to execute",
      },
      timeout: {
        type: "integer",
        description: "Timeout in milliseconds (max 600000)",
      },
    },
    required: ["command"],
  };

  private defaultTimeoutMs: number;

  constructor(options: { timeoutMs?: number } = {}) {
    super();
    this.defaultTimeoutMs = options.timeoutMs ?? 120000;
  }

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    const command = input.command as string;
    const requestedTimeout = input.timeout as number | undefined;

    // Calculate timeout
    const maxTimeout = 600000; // 10 minutes
    const timeoutMs = Math.min(
      requestedTimeout ?? this.defaultTimeoutMs,
      maxTimeout
    );

    return new Promise<ToolResult>((resolve) => {
      try {
        const proc = spawn("bash", ["-c", command], {
          cwd: process.cwd(),
        });

        let stdout = "";
        let stderr = "";
        let timedOut = false;

        // Set up timeout
        const timer = setTimeout(() => {
          timedOut = true;
          proc.kill();
          resolve(
            this.error(`Command timed out after ${(timeoutMs / 1000).toFixed(1)}s`)
          );
        }, timeoutMs);

        proc.stdout?.on("data", (data) => {
          stdout += data.toString();
        });

        proc.stderr?.on("data", (data) => {
          stderr += data.toString();
        });

        proc.on("close", (exitCode) => {
          clearTimeout(timer);
          if (timedOut) return;

          // Build output
          const parts: string[] = [];
          if (stdout) {
            parts.push(stdout);
          }
          if (stderr.trim()) {
            parts.push(`STDERR:\n${stderr}`);
          }

          let output = parts.length > 0 ? parts.join("\n") : "(no output)";

          // Truncate large outputs
          const maxLength = 30000;
          if (output.length > maxLength) {
            output = output.slice(0, maxLength) + "\n\n... (output truncated)";
          }

          // Check exit code
          if (exitCode !== 0) {
            resolve({
              content: `Exit code ${exitCode}\n${output}`,
              isError: true,
              metadata: { exitCode },
            });
          } else {
            resolve(this.success(output, { exitCode: exitCode ?? 0 }));
          }
        });

        proc.on("error", (err) => {
          clearTimeout(timer);
          resolve(this.error(`Executing command: ${err.message}`));
        });
      } catch (err) {
        resolve(this.error(`Executing command: ${err}`));
      }
    });
  }
}
