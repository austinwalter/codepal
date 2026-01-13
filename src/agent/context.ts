/**
 * Conversation context management.
 */

import type { ImageContent, TextContent, ToolResultContent } from "../tools/base.ts";

export interface ContentBlock {
  type: "text" | "tool_use" | "tool_result" | "thinking";
  text?: string;
  id?: string;
  name?: string;
  input?: Record<string, unknown>;
  tool_use_id?: string;
  /** Tool result content - can be string or array of image/text blocks */
  content?: ToolResultContent;
  is_error?: boolean;
  thinking?: string;
}

export type { ImageContent, TextContent };

export interface Message {
  role: "user" | "assistant";
  content: string | ContentBlock[];
  timestamp: Date;
}

export interface UsageStats {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheCreationTokens: number;
}

/** Model pricing per 1M tokens (as of Jan 2025) */
export const MODEL_PRICING: Record<string, { input: number; output: number }> = {
  "claude-sonnet-4-5-20250929": { input: 3.0, output: 15.0 },
  "claude-opus-4-5-20251101": { input: 15.0, output: 75.0 },
  "claude-haiku-3-5-20241022": { input: 0.25, output: 1.25 },
};

export class ConversationContext {
  messages: Message[] = [];
  systemPrompt: string = "";
  usageStats: UsageStats = {
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheCreationTokens: 0,
  };

  /**
   * Add a user message to the conversation.
   */
  addUserMessage(content: string): void {
    this.messages.push({
      role: "user",
      content,
      timestamp: new Date(),
    });
  }

  /**
   * Add an assistant message to the conversation.
   */
  addAssistantMessage(content: string | ContentBlock[]): void {
    this.messages.push({
      role: "assistant",
      content,
      timestamp: new Date(),
    });
  }

  /**
   * Add tool results as a user message.
   */
  addToolResults(results: ContentBlock[]): void {
    this.messages.push({
      role: "user",
      content: results,
      timestamp: new Date(),
    });
  }

  /**
   * Convert to Anthropic API message format.
   */
  toAPIMessages(): Array<{ role: string; content: string | ContentBlock[] }> {
    return this.messages.map((msg) => ({
      role: msg.role,
      content: msg.content,
    }));
  }

  /**
   * Add usage statistics from an API response.
   */
  addUsage(usage: Partial<UsageStats>): void {
    this.usageStats.inputTokens += usage.inputTokens ?? 0;
    this.usageStats.outputTokens += usage.outputTokens ?? 0;
    this.usageStats.cacheReadTokens += usage.cacheReadTokens ?? 0;
    this.usageStats.cacheCreationTokens += usage.cacheCreationTokens ?? 0;
  }

  /**
   * Get total tokens used.
   */
  get totalTokens(): number {
    return this.usageStats.inputTokens + this.usageStats.outputTokens;
  }

  /**
   * Estimate cost based on model pricing.
   */
  estimateCost(model: string): number {
    const prices =
      MODEL_PRICING[model] ?? MODEL_PRICING["claude-sonnet-4-5-20250929"]!;
    const inputCost = (this.usageStats.inputTokens / 1_000_000) * prices.input;
    const outputCost = (this.usageStats.outputTokens / 1_000_000) * prices.output;
    return inputCost + outputCost;
  }

  /**
   * Estimate token count from content (rough: 4 chars per token).
   */
  getTokenEstimate(): number {
    let totalChars = 0;
    for (const msg of this.messages) {
      if (typeof msg.content === "string") {
        totalChars += msg.content.length;
      } else {
        totalChars += JSON.stringify(msg.content).length;
      }
    }
    return Math.ceil(totalChars / 4);
  }

  /**
   * Clear all messages and reset usage stats.
   */
  clear(): void {
    this.messages = [];
    this.usageStats = {
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheCreationTokens: 0,
    };
  }
}
