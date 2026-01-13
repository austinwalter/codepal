/**
 * Tests for configuration and settings.
 */

import { describe, test, expect, beforeEach, afterEach } from "vitest";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

import {
  loadConfig,
  saveConfig,
  getApiKey,
  resolveModel,
  getSettings,
  MODEL_ALIASES,
} from "../config/settings.ts";

// Save original env
const ORIGINAL_ENV = { ...process.env };
const TEST_HOME = join(tmpdir(), "codepal-config-test-" + Date.now());

beforeEach(() => {
  mkdirSync(join(TEST_HOME, ".codepal"), { recursive: true });
  process.env.HOME = TEST_HOME;
  // Clear relevant env vars
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.CODEPAL_MODEL;
  delete process.env.CODEPAL_THEME;
});

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
  rmSync(TEST_HOME, { recursive: true, force: true });
});

describe("MODEL_ALIASES", () => {
  test("has sonnet alias", () => {
    expect(MODEL_ALIASES.sonnet).toBe("claude-sonnet-4-5-20250929");
  });

  test("has opus alias", () => {
    expect(MODEL_ALIASES.opus).toBe("claude-opus-4-5-20251101");
  });

  test("has haiku alias", () => {
    expect(MODEL_ALIASES.haiku).toBe("claude-haiku-3-5-20241022");
  });
});

describe("resolveModel", () => {
  test("resolves sonnet alias", () => {
    expect(resolveModel("sonnet")).toBe("claude-sonnet-4-5-20250929");
  });

  test("resolves opus alias", () => {
    expect(resolveModel("opus")).toBe("claude-opus-4-5-20251101");
  });

  test("resolves haiku alias", () => {
    expect(resolveModel("haiku")).toBe("claude-haiku-3-5-20241022");
  });

  test("passes through unknown model names", () => {
    expect(resolveModel("claude-custom-model")).toBe("claude-custom-model");
  });
});

describe("loadConfig", () => {
  test("returns empty object when no config file", () => {
    const config = loadConfig();
    expect(config).toEqual({});
  });

  test("loads config from file", () => {
    const configPath = join(TEST_HOME, ".codepal", "config.json");
    writeFileSync(configPath, JSON.stringify({ apiKey: "test-key", theme: "dark" }));

    const config = loadConfig();

    expect(config.apiKey).toBe("test-key");
    expect(config.theme).toBe("dark");
  });

  test("handles invalid JSON gracefully", () => {
    const configPath = join(TEST_HOME, ".codepal", "config.json");
    writeFileSync(configPath, "invalid json{");

    const config = loadConfig();
    expect(config).toEqual({});
  });
});

describe("saveConfig", () => {
  test("saves config to file", () => {
    saveConfig({ apiKey: "saved-key" });

    const { readFileSync, existsSync } = require("node:fs");
    const configPath = join(TEST_HOME, ".codepal", "config.json");

    expect(existsSync(configPath)).toBe(true);

    const saved = JSON.parse(readFileSync(configPath, "utf-8"));
    expect(saved.apiKey).toBe("saved-key");
  });

  test("creates config directory if missing", () => {
    rmSync(join(TEST_HOME, ".codepal"), { recursive: true, force: true });

    saveConfig({ test: "value" });

    const { existsSync } = require("node:fs");
    expect(existsSync(join(TEST_HOME, ".codepal", "config.json"))).toBe(true);
  });
});

describe("getApiKey", () => {
  test("returns env var if set", () => {
    process.env.ANTHROPIC_API_KEY = "env-api-key";

    expect(getApiKey()).toBe("env-api-key");
  });

  test("returns config file key if env not set", () => {
    saveConfig({ apiKey: "config-api-key" });

    expect(getApiKey()).toBe("config-api-key");
  });

  test("prefers env var over config file", () => {
    process.env.ANTHROPIC_API_KEY = "env-key";
    saveConfig({ apiKey: "config-key" });

    expect(getApiKey()).toBe("env-key");
  });

  test("returns undefined if not configured", () => {
    expect(getApiKey()).toBeUndefined();
  });
});

describe("getSettings", () => {
  test("throws if no API key", () => {
    expect(() => getSettings()).toThrow("API key not configured");
  });

  test("returns settings with API key", () => {
    process.env.ANTHROPIC_API_KEY = "test-key";

    const settings = getSettings();

    expect(settings.anthropicApiKey).toBe("test-key");
  });

  test("uses default model", () => {
    process.env.ANTHROPIC_API_KEY = "test-key";

    const settings = getSettings();

    expect(settings.model).toBe("claude-sonnet-4-5-20250929");
  });

  test("accepts model override", () => {
    process.env.ANTHROPIC_API_KEY = "test-key";

    const settings = getSettings({ model: "claude-opus-4-5-20251101" });

    expect(settings.model).toBe("claude-opus-4-5-20251101");
  });

  test("resolves model aliases in overrides", () => {
    process.env.ANTHROPIC_API_KEY = "test-key";

    const settings = getSettings({ model: "haiku" });

    expect(settings.model).toBe("claude-haiku-3-5-20241022");
  });

  test("uses default max tokens", () => {
    process.env.ANTHROPIC_API_KEY = "test-key";

    const settings = getSettings();

    expect(settings.maxTokens).toBe(8096);
  });

  test("uses default max iterations", () => {
    process.env.ANTHROPIC_API_KEY = "test-key";

    const settings = getSettings();

    expect(settings.maxIterations).toBe(20);
  });

  test("uses default bash timeout", () => {
    process.env.ANTHROPIC_API_KEY = "test-key";

    const settings = getSettings();

    expect(settings.bashTimeoutMs).toBe(120000);
  });

  test("uses default theme", () => {
    process.env.ANTHROPIC_API_KEY = "test-key";

    const settings = getSettings();

    expect(settings.theme).toBe("default");
  });

  test("enables auto-save by default", () => {
    process.env.ANTHROPIC_API_KEY = "test-key";

    const settings = getSettings();

    expect(settings.autoSaveSessions).toBe(true);
  });

  test("enables auto-summarize by default", () => {
    process.env.ANTHROPIC_API_KEY = "test-key";

    const settings = getSettings();

    expect(settings.autoSummarize).toBe(true);
  });

  test("uses default summarize threshold", () => {
    process.env.ANTHROPIC_API_KEY = "test-key";

    const settings = getSettings();

    expect(settings.summarizeThreshold).toBe(50000);
  });

  test("thinking disabled by default", () => {
    process.env.ANTHROPIC_API_KEY = "test-key";

    const settings = getSettings();

    expect(settings.enableThinking).toBe(false);
  });

  test("dry run disabled by default", () => {
    process.env.ANTHROPIC_API_KEY = "test-key";

    const settings = getSettings();

    expect(settings.dryRun).toBe(false);
  });

  test("no cost limit by default", () => {
    process.env.ANTHROPIC_API_KEY = "test-key";

    const settings = getSettings();

    expect(settings.maxCost).toBeNull();
  });

  test("accepts all overrides", () => {
    process.env.ANTHROPIC_API_KEY = "test-key";

    const settings = getSettings({
      maxTokens: 4000,
      maxIterations: 10,
      bashTimeoutMs: 60000,
      theme: "dark",
      enableThinking: true,
      thinkingBudget: 5000,
      autoSaveSessions: false,
      autoSummarize: false,
      maxCost: 1.0,
      dryRun: true,
    });

    expect(settings.maxTokens).toBe(4000);
    expect(settings.maxIterations).toBe(10);
    expect(settings.bashTimeoutMs).toBe(60000);
    expect(settings.theme).toBe("dark");
    expect(settings.enableThinking).toBe(true);
    expect(settings.thinkingBudget).toBe(5000);
    expect(settings.autoSaveSessions).toBe(false);
    expect(settings.autoSummarize).toBe(false);
    expect(settings.maxCost).toBe(1.0);
    expect(settings.dryRun).toBe(true);
  });
});
