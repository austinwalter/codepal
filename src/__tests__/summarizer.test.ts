/**
 * Tests for auto-summarization.
 */

import { describe, test, expect } from "vitest";
import { ConversationContext } from "../agent/context.ts";
import { shouldSummarize } from "../summarizer/index.ts";

describe("shouldSummarize", () => {
  test("returns false when under threshold", () => {
    const context = new ConversationContext();
    context.addUserMessage("Hello");

    expect(shouldSummarize(context, 50000)).toBe(false);
  });

  test("returns true when over threshold", () => {
    const context = new ConversationContext();
    // Add enough content to exceed threshold (4 chars per token estimate)
    // 50000 tokens * 4 chars = 200000 chars
    context.addUserMessage("x".repeat(200001));

    expect(shouldSummarize(context, 50000)).toBe(true);
  });

  test("uses default threshold of 50000", () => {
    const context = new ConversationContext();
    context.addUserMessage("short message");

    expect(shouldSummarize(context)).toBe(false);
  });

  test("considers all messages in estimate", () => {
    const context = new ConversationContext();
    // Each message adds to the total
    for (let i = 0; i < 100; i++) {
      context.addUserMessage("x".repeat(1000)); // ~250 tokens each
    }
    // Total: ~25000 tokens, under 50000 threshold
    expect(shouldSummarize(context, 50000)).toBe(false);

    // Add more to exceed
    for (let i = 0; i < 100; i++) {
      context.addUserMessage("x".repeat(1000));
    }
    // Total: ~50000 tokens, at threshold
    expect(shouldSummarize(context, 50000)).toBe(true);
  });
});

// Note: summarizeContext() requires API access, so we only test the helper functions
// Integration tests with mocked API would be needed for full coverage

describe("summarizer integration", () => {
  test("summarizer module exports expected functions", async () => {
    const summarizer = await import("../summarizer/index.ts");

    expect(typeof summarizer.shouldSummarize).toBe("function");
    expect(typeof summarizer.summarizeContext).toBe("function");
  });
});
