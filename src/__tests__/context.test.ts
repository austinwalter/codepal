/**
 * Tests for conversation context management.
 */

import { describe, test, expect } from "vitest";
import { ConversationContext, MODEL_PRICING } from "../agent/context.ts";

describe("ConversationContext", () => {
  test("starts with empty messages", () => {
    const context = new ConversationContext();
    expect(context.messages).toHaveLength(0);
  });

  test("adds user messages", () => {
    const context = new ConversationContext();
    context.addUserMessage("Hello");

    expect(context.messages).toHaveLength(1);
    expect(context.messages[0]!.role).toBe("user");
    expect(context.messages[0]!.content).toBe("Hello");
  });

  test("adds assistant messages", () => {
    const context = new ConversationContext();
    context.addAssistantMessage("Hi there!");

    expect(context.messages).toHaveLength(1);
    expect(context.messages[0]!.role).toBe("assistant");
    expect(context.messages[0]!.content).toBe("Hi there!");
  });

  test("adds tool results", () => {
    const context = new ConversationContext();
    context.addToolResults([
      {
        type: "tool_result",
        tool_use_id: "tool_123",
        content: "Result content",
      },
    ]);

    expect(context.messages).toHaveLength(1);
    expect(context.messages[0]!.role).toBe("user");
  });

  test("tracks timestamps", () => {
    const context = new ConversationContext();
    const before = new Date();
    context.addUserMessage("Test");
    const after = new Date();

    expect(context.messages[0]!.timestamp.getTime()).toBeGreaterThanOrEqual(before.getTime());
    expect(context.messages[0]!.timestamp.getTime()).toBeLessThanOrEqual(after.getTime());
  });
});

describe("ConversationContext.toAPIMessages", () => {
  test("converts messages to API format", () => {
    const context = new ConversationContext();
    context.addUserMessage("Hello");
    context.addAssistantMessage("Hi!");

    const apiMessages = context.toAPIMessages();

    expect(apiMessages).toHaveLength(2);
    expect(apiMessages[0]).toEqual({ role: "user", content: "Hello" });
    expect(apiMessages[1]).toEqual({ role: "assistant", content: "Hi!" });
  });

  test("excludes timestamps from API format", () => {
    const context = new ConversationContext();
    context.addUserMessage("Test");

    const apiMessages = context.toAPIMessages();

    expect(apiMessages[0]).not.toHaveProperty("timestamp");
  });
});

describe("ConversationContext.usageStats", () => {
  test("starts with zero usage", () => {
    const context = new ConversationContext();

    expect(context.usageStats.inputTokens).toBe(0);
    expect(context.usageStats.outputTokens).toBe(0);
    expect(context.totalTokens).toBe(0);
  });

  test("accumulates usage", () => {
    const context = new ConversationContext();
    context.addUsage({ inputTokens: 100, outputTokens: 50 });
    context.addUsage({ inputTokens: 200, outputTokens: 100 });

    expect(context.usageStats.inputTokens).toBe(300);
    expect(context.usageStats.outputTokens).toBe(150);
    expect(context.totalTokens).toBe(450);
  });

  test("handles partial usage updates", () => {
    const context = new ConversationContext();
    context.addUsage({ inputTokens: 100 });

    expect(context.usageStats.inputTokens).toBe(100);
    expect(context.usageStats.outputTokens).toBe(0);
  });
});

describe("ConversationContext.estimateCost", () => {
  test("calculates cost for sonnet model", () => {
    const context = new ConversationContext();
    context.addUsage({ inputTokens: 1_000_000, outputTokens: 1_000_000 });

    const cost = context.estimateCost("claude-sonnet-4-5-20250929");

    // Sonnet: $3/M input + $15/M output = $18
    expect(cost).toBe(18);
  });

  test("calculates cost for opus model", () => {
    const context = new ConversationContext();
    context.addUsage({ inputTokens: 1_000_000, outputTokens: 1_000_000 });

    const cost = context.estimateCost("claude-opus-4-5-20251101");

    // Opus: $15/M input + $75/M output = $90
    expect(cost).toBe(90);
  });

  test("calculates cost for haiku model", () => {
    const context = new ConversationContext();
    context.addUsage({ inputTokens: 1_000_000, outputTokens: 1_000_000 });

    const cost = context.estimateCost("claude-haiku-3-5-20241022");

    // Haiku: $0.25/M input + $1.25/M output = $1.50
    expect(cost).toBe(1.5);
  });

  test("uses sonnet pricing for unknown models", () => {
    const context = new ConversationContext();
    context.addUsage({ inputTokens: 1_000_000, outputTokens: 1_000_000 });

    const cost = context.estimateCost("unknown-model");

    expect(cost).toBe(18); // Same as sonnet
  });
});

describe("ConversationContext.getTokenEstimate", () => {
  test("estimates tokens from content length", () => {
    const context = new ConversationContext();
    // 400 characters ≈ 100 tokens (4 chars per token)
    context.addUserMessage("a".repeat(400));

    const estimate = context.getTokenEstimate();

    expect(estimate).toBe(100);
  });

  test("handles complex content blocks", () => {
    const context = new ConversationContext();
    context.addAssistantMessage([
      { type: "text", text: "Hello" },
      { type: "tool_use", name: "Read", input: { file: "test.txt" } },
    ]);

    const estimate = context.getTokenEstimate();
    expect(estimate).toBeGreaterThan(0);
  });
});

describe("ConversationContext.clear", () => {
  test("clears all messages", () => {
    const context = new ConversationContext();
    context.addUserMessage("Hello");
    context.addAssistantMessage("Hi!");

    context.clear();

    expect(context.messages).toHaveLength(0);
  });

  test("resets usage stats", () => {
    const context = new ConversationContext();
    context.addUsage({ inputTokens: 100, outputTokens: 50 });

    context.clear();

    expect(context.usageStats.inputTokens).toBe(0);
    expect(context.usageStats.outputTokens).toBe(0);
  });
});

describe("MODEL_PRICING", () => {
  test("has pricing for all main models", () => {
    expect(MODEL_PRICING["claude-sonnet-4-5-20250929"]).toBeDefined();
    expect(MODEL_PRICING["claude-opus-4-5-20251101"]).toBeDefined();
    expect(MODEL_PRICING["claude-haiku-3-5-20241022"]).toBeDefined();
  });

  test("pricing has input and output rates", () => {
    for (const [model, pricing] of Object.entries(MODEL_PRICING)) {
      expect(pricing.input).toBeGreaterThan(0);
      expect(pricing.output).toBeGreaterThan(0);
    }
  });
});
