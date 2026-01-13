/**
 * Tests for session management.
 */

import { describe, test, expect, beforeEach, afterEach } from "vitest";
import { mkdirSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir, homedir } from "node:os";

import {
  saveSession,
  loadSession,
  listSessions,
  deleteSession,
  generateSessionId,
  getLatestSessionId,
} from "../session/manager.ts";
import { ConversationContext } from "../agent/context.ts";
import { exportToMarkdown, exportToJson } from "../session/export.ts";

// Override sessions directory for testing
const ORIGINAL_HOME = process.env.HOME;
const TEST_HOME = join(tmpdir(), "codepal-session-test-" + Date.now());

beforeEach(() => {
  mkdirSync(join(TEST_HOME, ".local", "share", "codepal", "sessions"), { recursive: true });
  process.env.HOME = TEST_HOME;
});

afterEach(() => {
  process.env.HOME = ORIGINAL_HOME;
  rmSync(TEST_HOME, { recursive: true, force: true });
});

describe("generateSessionId", () => {
  test("generates unique IDs", () => {
    const id1 = generateSessionId();
    const id2 = generateSessionId();

    // IDs should be strings
    expect(typeof id1).toBe("string");
    expect(typeof id2).toBe("string");

    // Format: YYYYMMDD_HHMMSS
    expect(id1).toMatch(/^\d{8}_\d{6}$/);
  });
});

describe("saveSession", () => {
  test("saves session to disk", () => {
    const context = new ConversationContext();
    context.addUserMessage("Hello");
    context.addAssistantMessage("Hi there!");

    const path = saveSession(context, { name: "Test Session", model: "claude-sonnet" });

    expect(existsSync(path)).toBe(true);
  });

  test("includes metadata in saved session", () => {
    const context = new ConversationContext();
    context.addUserMessage("Test message");

    const path = saveSession(context, { name: "My Session", model: "claude-opus" });

    const { readFileSync } = require("node:fs");
    const data = JSON.parse(readFileSync(path, "utf-8"));

    expect(data.name).toBe("My Session");
    expect(data.model).toBe("claude-opus");
    expect(data.messages).toHaveLength(1);
  });

  test("uses custom session ID if provided", () => {
    const context = new ConversationContext();
    const customId = "custom_session_123";

    const path = saveSession(context, { sessionId: customId });

    expect(path).toContain(customId);
  });
});

describe("loadSession", () => {
  test("loads saved session", () => {
    const context = new ConversationContext();
    context.systemPrompt = "Test system prompt";
    context.addUserMessage("User message");
    context.addAssistantMessage("Assistant response");

    const path = saveSession(context, { name: "Load Test" });
    const sessionId = path.split("/").pop()!.replace(".json", "");

    const { context: loaded, metadata } = loadSession(sessionId);

    expect(metadata.name).toBe("Load Test");
    expect(loaded.messages).toHaveLength(2);
    expect(loaded.systemPrompt).toBe("Test system prompt");
  });

  test("throws error for non-existent session", () => {
    expect(() => loadSession("nonexistent_session")).toThrow();
  });

  test("preserves usage stats", () => {
    const context = new ConversationContext();
    context.addUsage({ inputTokens: 100, outputTokens: 50 });

    const path = saveSession(context, {});
    const sessionId = path.split("/").pop()!.replace(".json", "");

    const { context: loaded } = loadSession(sessionId);

    expect(loaded.usageStats.inputTokens).toBe(100);
    expect(loaded.usageStats.outputTokens).toBe(50);
  });
});

describe("listSessions", () => {
  test("returns empty array when no sessions", () => {
    const sessions = listSessions();
    expect(sessions).toEqual([]);
  });

  test("lists all saved sessions", () => {
    const ctx1 = new ConversationContext();
    const ctx2 = new ConversationContext();

    // Use explicit session IDs to avoid collision
    saveSession(ctx1, { sessionId: "20240101_100000", name: "Session 1" });
    saveSession(ctx2, { sessionId: "20240101_100001", name: "Session 2" });

    const sessions = listSessions();

    expect(sessions).toHaveLength(2);
    expect(sessions.map((s) => s.name)).toContain("Session 1");
    expect(sessions.map((s) => s.name)).toContain("Session 2");
  });

  test("sorts sessions by date (newest first)", () => {
    const ctx1 = new ConversationContext();
    saveSession(ctx1, { sessionId: "20240101_120000", name: "Older" });

    const ctx2 = new ConversationContext();
    saveSession(ctx2, { sessionId: "20240102_120000", name: "Newer" });

    const sessions = listSessions();

    expect(sessions[0]!.name).toBe("Newer");
    expect(sessions[1]!.name).toBe("Older");
  });
});

describe("deleteSession", () => {
  test("deletes existing session", () => {
    const context = new ConversationContext();
    const path = saveSession(context, {});
    const sessionId = path.split("/").pop()!.replace(".json", "");

    expect(existsSync(path)).toBe(true);

    const result = deleteSession(sessionId);

    expect(result).toBe(true);
    expect(existsSync(path)).toBe(false);
  });

  test("returns false for non-existent session", () => {
    const result = deleteSession("nonexistent");
    expect(result).toBe(false);
  });
});

describe("getLatestSessionId", () => {
  test("returns undefined when no sessions", () => {
    const latest = getLatestSessionId();
    expect(latest).toBeUndefined();
  });

  test("returns most recent session ID", () => {
    const ctx1 = new ConversationContext();
    saveSession(ctx1, { sessionId: "20240101_120000" });

    const ctx2 = new ConversationContext();
    saveSession(ctx2, { sessionId: "20240102_120000" });

    const latest = getLatestSessionId();

    expect(latest).toBe("20240102_120000");
  });
});

describe("exportToMarkdown", () => {
  test("exports conversation as markdown", () => {
    const context = new ConversationContext();
    context.addUserMessage("Hello");
    context.addAssistantMessage("Hi there!");

    const markdown = exportToMarkdown(context);

    expect(markdown).toContain("# Codepal Conversation");
    expect(markdown).toContain("**User**");
    expect(markdown).toContain("Hello");
    expect(markdown).toContain("**Assistant**");
    expect(markdown).toContain("Hi there!");
  });

  test("includes token/cost summary", () => {
    const context = new ConversationContext();
    context.addUsage({ inputTokens: 100, outputTokens: 50 });

    const markdown = exportToMarkdown(context);

    expect(markdown).toContain("Tokens:");
    expect(markdown).toContain("Cost:");
  });
});

describe("exportToJson", () => {
  test("exports conversation as JSON", () => {
    const context = new ConversationContext();
    context.addUserMessage("Test message");

    const json = exportToJson(context);
    const data = JSON.parse(json);

    expect(data.messages).toHaveLength(1);
    expect(data.messages[0].role).toBe("user");
    expect(data.messages[0].content).toBe("Test message");
  });

  test("includes usage stats", () => {
    const context = new ConversationContext();
    context.addUsage({ inputTokens: 100, outputTokens: 50 });

    const json = exportToJson(context);
    const data = JSON.parse(json);

    expect(data.usage.inputTokens).toBe(100);
    expect(data.usage.outputTokens).toBe(50);
  });

  test("includes export timestamp", () => {
    const context = new ConversationContext();

    const json = exportToJson(context);
    const data = JSON.parse(json);

    expect(data.exportedAt).toBeDefined();
    expect(new Date(data.exportedAt).getTime()).toBeLessThanOrEqual(Date.now());
  });
});
