/**
 * Session export utilities.
 */

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ConversationContext } from "../agent/context.ts";

/**
 * Export conversation to Markdown.
 */
export function exportToMarkdown(
  context: ConversationContext,
  filepath?: string
): string {
  const lines: string[] = [];
  lines.push("# Codepal Conversation");
  lines.push("");
  lines.push(`Date: ${new Date().toISOString()}`);
  lines.push("");
  lines.push("---");
  lines.push("");

  for (const msg of context.messages) {
    const role = msg.role === "user" ? "**User**" : "**Assistant**";
    lines.push(role);
    lines.push("");

    if (typeof msg.content === "string") {
      lines.push(msg.content);
    } else {
      for (const block of msg.content) {
        if (block.type === "text" && block.text) {
          lines.push(block.text);
        } else if (block.type === "tool_use") {
          lines.push(`> Tool: ${block.name}`);
          lines.push(`> Input: \`${JSON.stringify(block.input)}\``);
        } else if (block.type === "tool_result") {
          const content =
            typeof block.content === "string"
              ? block.content.slice(0, 200)
              : JSON.stringify(block.content).slice(0, 200);
          lines.push(`> Result: ${block.is_error ? "Error: " : ""}${content}`);
        }
      }
    }

    lines.push("");
    lines.push("---");
    lines.push("");
  }

  lines.push("");
  lines.push(
    `Tokens: ${context.totalTokens.toLocaleString()} | Cost: ~$${context.estimateCost("claude-sonnet-4-5-20250929").toFixed(4)}`
  );

  const content = lines.join("\n");

  if (filepath) {
    writeFileSync(filepath, content);
  }

  return content;
}

/**
 * Export conversation to JSON.
 */
export function exportToJson(
  context: ConversationContext,
  filepath?: string
): string {
  const data = {
    exportedAt: new Date().toISOString(),
    systemPrompt: context.systemPrompt,
    messages: context.messages.map((msg) => ({
      role: msg.role,
      content: msg.content,
      timestamp: msg.timestamp.toISOString(),
    })),
    usage: context.usageStats,
  };

  const content = JSON.stringify(data, null, 2);

  if (filepath) {
    writeFileSync(filepath, content);
  }

  return content;
}
