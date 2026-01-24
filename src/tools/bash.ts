/**
 * Bash tool - executes shell commands.
 */

import { Tool, type ToolResult, type JSONSchema, type ToolExecuteOptions } from "./base.ts";
import { spawn } from "node:child_process";
import { logger } from "../utils/logger.ts";

const log = logger.child("bash");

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

  async execute(input: Record<string, unknown>, options?: ToolExecuteOptions): Promise<ToolResult> {
    const command = input.command as string;
    const requestedTimeout = input.timeout as number | undefined;
    const onOutput = options?.onOutput;

    // Calculate timeout
    const maxTimeout = 600000; // 10 minutes
    const timeoutMs = Math.min(
      requestedTimeout ?? this.defaultTimeoutMs,
      maxTimeout
    );

    log.debug("Executing command", {
      command: command.length > 100 ? command.slice(0, 100) + "..." : command,
      timeoutMs,
      cwd: process.cwd(),
    });

    const startTime = performance.now();

    return new Promise<ToolResult>((resolve) => {
      try {
        const proc = spawn("bash", ["-c", command], {
          cwd: process.cwd(),
          // Use 'ignore' for stdin to prevent conflicts with Ink's stdin management
          stdio: ["ignore", "pipe", "pipe"],
          // Prevent child processes from trying to use the terminal
          env: {
            ...process.env,
            // Disable interactive features
            CI: "true",
            TERM: "dumb",
            NO_COLOR: "1",
            FORCE_COLOR: "0",
            // Prevent npm/npx from using spinners
            npm_config_progress: "false",
            npm_config_spin: "false",
          },
          // Detach from controlling terminal
          detached: false,
        });

        log.debug("Process spawned", { pid: proc.pid });

        let stdout = "";
        let stderr = "";
        let timedOut = false;

        // Progress logging for long-running commands
        const progressInterval = setInterval(() => {
          const elapsed = ((performance.now() - startTime) / 1000).toFixed(1);
          log.debug("Command still running", {
            pid: proc.pid,
            elapsedSec: elapsed,
            stdoutLen: stdout.length,
            stderrLen: stderr.length,
          });
        }, 10000); // Log every 10 seconds

        // Set up timeout
        const timer = setTimeout(() => {
          timedOut = true;
          clearInterval(progressInterval);
          log.warn("Command timed out", {
            pid: proc.pid,
            timeoutMs,
            command: command.slice(0, 50),
          });
          proc.kill();
          resolve(
            this.error(`Command timed out after ${(timeoutMs / 1000).toFixed(1)}s`)
          );
        }, timeoutMs);

        proc.stdout?.on("data", (data) => {
          const chunk = data.toString();
          stdout += chunk;
          if (onOutput) {
            onOutput(chunk, "stdout");
          }
        });

        proc.stderr?.on("data", (data) => {
          const chunk = data.toString();
          stderr += chunk;
          if (onOutput) {
            onOutput(chunk, "stderr");
          }
        });

        proc.on("close", (exitCode) => {
          clearTimeout(timer);
          clearInterval(progressInterval);
          if (timedOut) return;

          const duration = performance.now() - startTime;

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
            log.debug("Command failed", {
              exitCode,
              durationMs: duration.toFixed(2),
              stderrLen: stderr.length,
            });
            resolve({
              content: `Exit code ${exitCode}\n${output}`,
              isError: true,
              metadata: { exitCode },
            });
          } else {
            log.debug("Command succeeded", {
              exitCode,
              durationMs: duration.toFixed(2),
              outputLen: output.length,
            });
            resolve(this.success(output, { exitCode: exitCode ?? 0 }));
          }
        });

        proc.on("error", (err) => {
          clearTimeout(timer);
          clearInterval(progressInterval);
          log.error("Process error", { error: err.message });
          resolve(this.error(`Executing command: ${err.message}`));
        });
      } catch (err) {
        resolve(this.error(`Executing command: ${err}`));
      }
    });
  }
}
