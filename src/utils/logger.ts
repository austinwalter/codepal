/**
 * Logging utility with multiple outputs and log levels.
 *
 * Enable debug logging via:
 * - CLI flag: --debug
 * - Environment variable: DEBUG=1 or DEBUG=codepal
 *
 * Logs are written to:
 * - stderr (when debug enabled)
 * - ~/.codepal/debug.log (when file logging enabled)
 */

import { existsSync, mkdirSync, appendFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

export type LogLevel = "debug" | "info" | "warn" | "error";

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  category: string;
  message: string;
  data?: unknown;
}

interface LoggerOptions {
  /** Enable debug output to stderr */
  debug?: boolean;
  /** Enable file logging */
  fileLogging?: boolean;
  /** Log file path (default: ~/.codepal/debug.log) */
  logFile?: string;
  /** Minimum log level */
  minLevel?: LogLevel;
}

const LOG_LEVELS: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

const LOG_COLORS: Record<LogLevel, string> = {
  debug: "\x1b[36m", // cyan
  info: "\x1b[32m",  // green
  warn: "\x1b[33m",  // yellow
  error: "\x1b[31m", // red
};

const RESET = "\x1b[0m";
const DIM = "\x1b[2m";

class Logger {
  private options: Required<LoggerOptions>;
  private buffer: LogEntry[] = [];
  private subscribers: Set<(entry: LogEntry) => void> = new Set();

  constructor(options: LoggerOptions = {}) {
    const debugEnv = process.env.DEBUG;
    const isDebugEnabled = options.debug ??
      (debugEnv === "1" || debugEnv === "true" || debugEnv === "codepal" || debugEnv === "*");

    this.options = {
      debug: isDebugEnabled,
      fileLogging: options.fileLogging ?? isDebugEnabled,
      logFile: options.logFile ?? join(homedir(), ".codepal", "debug.log"),
      minLevel: options.minLevel ?? (isDebugEnabled ? "debug" : "warn"),
    };

    // Ensure log directory exists
    if (this.options.fileLogging) {
      const logDir = join(homedir(), ".codepal");
      if (!existsSync(logDir)) {
        mkdirSync(logDir, { recursive: true });
      }
    }
  }

  /**
   * Update logger options at runtime.
   */
  configure(options: Partial<LoggerOptions>): void {
    Object.assign(this.options, options);

    // If enabling debug, also set minLevel to debug
    if (options.debug && !options.minLevel) {
      this.options.minLevel = "debug";
    }

    // Ensure log directory exists when enabling file logging
    if (options.fileLogging) {
      const logDir = join(homedir(), ".codepal");
      if (!existsSync(logDir)) {
        mkdirSync(logDir, { recursive: true });
      }
    }
  }

  /**
   * Check if debug mode is enabled.
   */
  isDebugEnabled(): boolean {
    return this.options.debug;
  }

  /**
   * Subscribe to log entries (for UI debug panel).
   */
  subscribe(callback: (entry: LogEntry) => void): () => void {
    this.subscribers.add(callback);
    return () => this.subscribers.delete(callback);
  }

  /**
   * Get recent log entries from buffer.
   */
  getBuffer(): LogEntry[] {
    return [...this.buffer];
  }

  /**
   * Clear the log buffer.
   */
  clearBuffer(): void {
    this.buffer = [];
  }

  private shouldLog(level: LogLevel): boolean {
    return LOG_LEVELS[level] >= LOG_LEVELS[this.options.minLevel];
  }

  private formatTimestamp(): string {
    return new Date().toISOString();
  }

  private formatForConsole(entry: LogEntry): string {
    const color = LOG_COLORS[entry.level];
    const levelStr = entry.level.toUpperCase().padEnd(5);
    const time = entry.timestamp.split("T")[1]?.slice(0, 12) ?? "";

    let msg = `${DIM}${time}${RESET} ${color}${levelStr}${RESET} [${entry.category}] ${entry.message}`;

    if (entry.data !== undefined) {
      const dataStr = typeof entry.data === "string"
        ? entry.data
        : JSON.stringify(entry.data, null, 2);

      // Truncate long data
      const maxLen = 500;
      const truncated = dataStr.length > maxLen
        ? dataStr.slice(0, maxLen) + "... (truncated)"
        : dataStr;

      msg += `\n${DIM}${truncated}${RESET}`;
    }

    return msg;
  }

  private formatForFile(entry: LogEntry): string {
    const dataStr = entry.data !== undefined
      ? ` | ${JSON.stringify(entry.data)}`
      : "";
    return `${entry.timestamp} [${entry.level.toUpperCase()}] [${entry.category}] ${entry.message}${dataStr}\n`;
  }

  private log(level: LogLevel, category: string, message: string, data?: unknown): void {
    if (!this.shouldLog(level)) return;

    const entry: LogEntry = {
      timestamp: this.formatTimestamp(),
      level,
      category,
      message,
      data,
    };

    // Add to buffer (keep last 1000 entries)
    this.buffer.push(entry);
    if (this.buffer.length > 1000) {
      this.buffer.shift();
    }

    // Notify subscribers
    for (const callback of this.subscribers) {
      try {
        callback(entry);
      } catch {
        // Ignore subscriber errors
      }
    }

    // Write to stderr if debug enabled
    if (this.options.debug && level !== "error") {
      process.stderr.write(this.formatForConsole(entry) + "\n");
    } else if (level === "error") {
      // Always write errors to stderr
      process.stderr.write(this.formatForConsole(entry) + "\n");
    }

    // Write to file if enabled
    if (this.options.fileLogging) {
      try {
        appendFileSync(this.options.logFile, this.formatForFile(entry));
      } catch {
        // Ignore file write errors
      }
    }
  }

  debug(category: string, message: string, data?: unknown): void {
    this.log("debug", category, message, data);
  }

  info(category: string, message: string, data?: unknown): void {
    this.log("info", category, message, data);
  }

  warn(category: string, message: string, data?: unknown): void {
    this.log("warn", category, message, data);
  }

  error(category: string, message: string, data?: unknown): void {
    this.log("error", category, message, data);
  }

  /**
   * Create a child logger with a fixed category.
   */
  child(category: string): CategoryLogger {
    return new CategoryLogger(this, category);
  }

  /**
   * Time an async operation.
   */
  async time<T>(category: string, operation: string, fn: () => Promise<T>): Promise<T> {
    const start = performance.now();
    this.debug(category, `Starting: ${operation}`);

    try {
      const result = await fn();
      const duration = performance.now() - start;
      this.debug(category, `Completed: ${operation}`, { durationMs: duration.toFixed(2) });
      return result;
    } catch (err) {
      const duration = performance.now() - start;
      this.error(category, `Failed: ${operation}`, {
        durationMs: duration.toFixed(2),
        error: err instanceof Error ? err.message : String(err)
      });
      throw err;
    }
  }
}

class CategoryLogger {
  constructor(private parent: Logger, private category: string) {}

  debug(message: string, data?: unknown): void {
    this.parent.debug(this.category, message, data);
  }

  info(message: string, data?: unknown): void {
    this.parent.info(this.category, message, data);
  }

  warn(message: string, data?: unknown): void {
    this.parent.warn(this.category, message, data);
  }

  error(message: string, data?: unknown): void {
    this.parent.error(this.category, message, data);
  }

  async time<T>(operation: string, fn: () => Promise<T>): Promise<T> {
    return this.parent.time(this.category, operation, fn);
  }
}

// Global logger instance
export const logger = new Logger();

// Export type for child loggers
export type { CategoryLogger, LogEntry };
