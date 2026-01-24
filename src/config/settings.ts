/**
 * Configuration and settings management.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

function getConfigDir(): string {
  return join(process.env.HOME ?? homedir(), ".codepal");
}

function getConfigFile(): string {
  return join(getConfigDir(), "config.json");
}

export interface Settings {
  /** Anthropic API key */
  anthropicApiKey: string;
  /** Model to use */
  model: string;
  /** Maximum tokens per response */
  maxTokens: number;
  /** Maximum agent iterations */
  maxIterations: number;
  /** Bash command timeout in milliseconds */
  bashTimeoutMs: number;

  // UI
  /** Theme name */
  theme: string;

  // Extended thinking
  /** Enable extended thinking */
  enableThinking: boolean;
  /** Thinking budget in tokens */
  thinkingBudget: number;

  // Session persistence
  /** Auto-save sessions */
  autoSaveSessions: boolean;

  // Auto-summarization
  /** Enable auto-summarization */
  autoSummarize: boolean;
  /** Token threshold for summarization */
  summarizeThreshold: number;
  /** Number of recent message pairs to keep */
  summarizeKeepRecent: number;

  // Cost management
  /** Maximum cost in USD (null for unlimited) */
  maxCost: number | null;

  // Dry run
  /** Preview changes without executing */
  dryRun: boolean;

  // Debugging
  /** Enable debug mode */
  debug: boolean;
  /** Enable file logging */
  fileLogging: boolean;
}

/**
 * Load configuration from file.
 */
export function loadConfig(): Record<string, unknown> {
  try {
    const configFile = getConfigFile();
    if (existsSync(configFile)) {
      return JSON.parse(readFileSync(configFile, "utf-8"));
    }
  } catch {
    // Ignore parse errors
  }
  return {};
}

/**
 * Save configuration to file.
 */
export function saveConfig(config: Record<string, unknown>): void {
  const configDir = getConfigDir();
  const configFile = getConfigFile();
  mkdirSync(configDir, { recursive: true });
  writeFileSync(configFile, JSON.stringify(config, null, 2) + "\n");
}

/**
 * Get API key from environment or config.
 */
export function getApiKey(): string | undefined {
  // Environment variable takes precedence
  if (process.env.ANTHROPIC_API_KEY) {
    return process.env.ANTHROPIC_API_KEY;
  }
  // Then config file
  const config = loadConfig();
  return config.apiKey as string | undefined;
}

/**
 * Model aliases for convenience.
 */
export const MODEL_ALIASES: Record<string, string> = {
  sonnet: "claude-sonnet-4-5-20250929",
  opus: "claude-opus-4-5-20251101",
  haiku: "claude-haiku-3-5-20241022",
};

/**
 * Resolve model name from alias.
 */
export function resolveModel(model: string): string {
  return MODEL_ALIASES[model] ?? model;
}

/**
 * Get settings with defaults and overrides.
 */
export function getSettings(overrides: Partial<Settings> = {}): Settings {
  const apiKey = overrides.anthropicApiKey ?? getApiKey();
  if (!apiKey) {
    throw new Error("API key not configured. Set ANTHROPIC_API_KEY or run 'codepal configure'");
  }

  const envModel = process.env.CODEPAL_MODEL ?? "claude-sonnet-4-5-20250929";

  return {
    anthropicApiKey: apiKey,
    model: resolveModel(overrides.model ?? envModel),
    maxTokens: overrides.maxTokens ?? (Number(process.env.CODEPAL_MAX_TOKENS) || 8096),
    maxIterations: overrides.maxIterations ?? (Number(process.env.CODEPAL_MAX_ITERATIONS) || 20),
    bashTimeoutMs: overrides.bashTimeoutMs ?? (Number(process.env.CODEPAL_BASH_TIMEOUT_MS) || 120000),
    theme: overrides.theme ?? (process.env.CODEPAL_THEME ?? "default"),
    enableThinking: overrides.enableThinking ?? process.env.CODEPAL_ENABLE_THINKING === "true",
    thinkingBudget: overrides.thinkingBudget ?? (Number(process.env.CODEPAL_THINKING_BUDGET) || 10000),
    autoSaveSessions: overrides.autoSaveSessions ?? process.env.CODEPAL_AUTO_SAVE !== "false",
    autoSummarize: overrides.autoSummarize ?? process.env.CODEPAL_AUTO_SUMMARIZE !== "false",
    summarizeThreshold: overrides.summarizeThreshold ?? (Number(process.env.CODEPAL_SUMMARIZE_THRESHOLD) || 50000),
    summarizeKeepRecent: overrides.summarizeKeepRecent ?? (Number(process.env.CODEPAL_SUMMARIZE_KEEP_RECENT) || 4),
    maxCost: overrides.maxCost ?? null,
    dryRun: overrides.dryRun ?? false,
    debug: overrides.debug ?? (process.env.DEBUG === "1" || process.env.DEBUG === "codepal"),
    fileLogging: overrides.fileLogging ?? (process.env.CODEPAL_FILE_LOGGING === "1"),
  };
}
