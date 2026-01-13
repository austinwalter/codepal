/**
 * Bash tool - executes shell commands.
 */

import { Tool, type ToolResult, type JSONSchema } from "./base.ts";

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

  constructor(defaultTimeoutMs: number = 120000) {
    super();
    this.defaultTimeoutMs = defaultTimeoutMs;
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

    try {
      // Use Bun's shell API
      const proc = Bun.spawn(["bash", "-c", command], {
        cwd: process.cwd(),
        stdout: "pipe",
        stderr: "pipe",
      });

      // Set up timeout
      const timeoutPromise = new Promise<"timeout">((resolve) => {
        setTimeout(() => resolve("timeout"), timeoutMs);
      });

      // Wait for process or timeout
      const result = await Promise.race([proc.exited, timeoutPromise]);

      if (result === "timeout") {
        proc.kill();
        return this.error(
          `Command timed out after ${(timeoutMs / 1000).toFixed(1)}s`
        );
      }

      // Read output
      const stdout = await new Response(proc.stdout).text();
      const stderr = await new Response(proc.stderr).text();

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
      const exitCode = proc.exitCode;
      if (exitCode !== 0) {
        return {
          content: `Exit code ${exitCode}\n${output}`,
          isError: true,
        };
      }

      return this.success(output);
    } catch (err) {
      return this.error(`Executing command: ${err}`);
    }
  }
}
