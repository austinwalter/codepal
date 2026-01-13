/**
 * Auto-summarization for long conversations.
 *
 * When context gets too long, this module summarizes older messages
 * to keep the conversation within token limits while preserving key information.
 */

import Anthropic from "@anthropic-ai/sdk";
import { ConversationContext, type Message, type ContentBlock } from "../agent/context.ts";

export interface SummarizerOptions {
  apiKey: string;
  /** Token threshold before summarization triggers (default: 50000) */
  threshold?: number;
  /** Number of recent messages to keep unsummarized (default: 10) */
  keepRecent?: number;
  /** Model to use for summarization (default: claude-haiku) */
  model?: string;
}

const SUMMARIZE_PROMPT = `Summarize the following conversation between a user and an AI assistant.
Focus on:
1. Key decisions and actions taken
2. Important files modified or created
3. Problems solved or in progress
4. Current task context

Keep the summary concise but include all essential context needed to continue the conversation.
Format as a brief narrative, not a list.`;

/**
 * Summarize older messages in a conversation context.
 */
export async function summarizeContext(
  context: ConversationContext,
  options: SummarizerOptions
): Promise<{ summarized: boolean; summary?: string; tokensReduced?: number }> {
  const threshold = options.threshold ?? 50000;
  const keepRecent = options.keepRecent ?? 10;
  const model = options.model ?? "claude-haiku-3-5-20241022";

  // Check if summarization is needed
  const estimatedTokens = context.getTokenEstimate();
  if (estimatedTokens < threshold) {
    return { summarized: false };
  }

  // Need at least some messages to summarize
  if (context.messages.length <= keepRecent + 2) {
    return { summarized: false };
  }

  // Split messages: older ones to summarize, recent ones to keep
  const messagesToSummarize = context.messages.slice(0, -keepRecent);
  const messagesToKeep = context.messages.slice(-keepRecent);

  // Build conversation text for summarization
  const conversationText = messagesToSummarize
    .map((msg) => {
      const role = msg.role === "user" ? "User" : "Assistant";
      const content = formatMessageContent(msg.content);
      return `${role}: ${content}`;
    })
    .join("\n\n");

  // Call API to summarize
  const client = new Anthropic({ apiKey: options.apiKey });

  try {
    const response = await client.messages.create({
      model,
      max_tokens: 2000,
      messages: [
        {
          role: "user",
          content: `${SUMMARIZE_PROMPT}\n\n---\n\n${conversationText}`,
        },
      ],
    });

    const summary =
      response.content[0]?.type === "text" ? response.content[0].text : "";

    if (!summary) {
      return { summarized: false };
    }

    // Calculate token reduction
    const oldTokens = context.getTokenEstimate();

    // Replace old messages with summary
    context.messages = [
      {
        role: "user",
        content: `[Previous conversation summary]\n${summary}`,
        timestamp: new Date(),
      },
      {
        role: "assistant",
        content: "I understand. I have the context from our previous conversation. How can I help you continue?",
        timestamp: new Date(),
      },
      ...messagesToKeep,
    ];

    const newTokens = context.getTokenEstimate();
    const tokensReduced = oldTokens - newTokens;

    return {
      summarized: true,
      summary,
      tokensReduced,
    };
  } catch (error) {
    console.error("Summarization failed:", error);
    return { summarized: false };
  }
}

/**
 * Format message content for summarization.
 */
function formatMessageContent(content: string | ContentBlock[]): string {
  if (typeof content === "string") {
    return content;
  }

  const parts: string[] = [];
  for (const block of content) {
    if (block.type === "text" && block.text) {
      parts.push(block.text);
    } else if (block.type === "tool_use") {
      parts.push(`[Used tool: ${block.name}]`);
    } else if (block.type === "tool_result") {
      const resultPreview =
        typeof block.content === "string"
          ? block.content.slice(0, 100)
          : "[complex result]";
      parts.push(`[Tool result: ${resultPreview}...]`);
    }
  }
  return parts.join("\n");
}

/**
 * Check if context should be summarized.
 */
export function shouldSummarize(
  context: ConversationContext,
  threshold: number = 50000
): boolean {
  return context.getTokenEstimate() >= threshold;
}
