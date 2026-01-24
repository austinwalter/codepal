/**
 * Agent loop implementation using ReAct pattern.
 */

import Anthropic from "@anthropic-ai/sdk";
import type { AgentEvent } from "./events.ts";
import { ConversationContext, type ContentBlock } from "./context.ts";
import type { ToolRegistry } from "../tools/registry.ts";
import type { Settings } from "../config/settings.ts";
import { buildSystemPrompt } from "./prompts.ts";
import { summarizeContext, shouldSummarize } from "../summarizer/index.ts";
import { AskUserQuestionTool } from "../tools/ask-user-question.ts";
import { createPendingQuestion } from "./question-channel.ts";
import { logger } from "../utils/logger.ts";

const log = logger.child("agent");

export interface AgentLoopOptions {
  systemPrompt?: string;
  appendSystemPrompt?: string;
}

interface ToolUseInfo {
  id: string;
  name: string;
  input: Record<string, unknown>;
}

export class AgentLoop {
  private client: Anthropic;
  private tools: ToolRegistry;
  private settings: Settings;
  public context: ConversationContext;

  constructor(
    toolRegistry: ToolRegistry,
    settings: Settings,
    options?: AgentLoopOptions
  ) {
    this.client = new Anthropic({ apiKey: settings.anthropicApiKey });
    this.tools = toolRegistry;
    this.settings = settings;
    this.context = new ConversationContext();

    // Build system prompt
    if (options?.systemPrompt) {
      this.context.systemPrompt = options.systemPrompt;
    } else {
      this.context.systemPrompt = buildSystemPrompt({
        cwd: process.cwd(),
        platform: `${process.platform} (${process.arch})`,
      });
    }

    if (options?.appendSystemPrompt) {
      this.context.systemPrompt += `\n\n${options.appendSystemPrompt}`;
    }
  }

  /**
   * Run the agent loop for a user message.
   * Yields events as they occur.
   */
  async *run(userMessage: string): AsyncGenerator<AgentEvent, void, unknown> {
    log.debug("Starting agent run", { messageLength: userMessage.length });
    this.context.addUserMessage(userMessage);

    for (
      let iteration = 0;
      iteration < this.settings.maxIterations;
      iteration++
    ) {
      log.debug(`Iteration ${iteration + 1}/${this.settings.maxIterations}`);
      yield { type: "thinking", status: "start" };

      // Build API parameters
      const apiParams: Anthropic.MessageCreateParams = {
        model: this.settings.model,
        max_tokens: this.settings.maxTokens,
        system: this.context.systemPrompt,
        tools: this.tools.getAllDefinitions() as Anthropic.Tool[],
        messages: this.context.toAPIMessages() as Anthropic.MessageParam[],
      };

      // Add extended thinking if enabled
      if (this.settings.enableThinking) {
        (apiParams as any).thinking = {
          type: "enabled",
          budget_tokens: this.settings.thinkingBudget,
        };
      }

      try {
        // Stream the response
        const stream = this.client.messages.stream(apiParams);
        yield { type: "thinking", status: "stop" };

        const toolUses: ToolUseInfo[] = [];
        const assistantContent: ContentBlock[] = [];
        let currentText = "";
        let currentToolInput = "";
        let currentToolInfo: { id: string; name: string } | null = null;
        let currentThinking = "";
        let inThinkingBlock = false;

        for await (const event of stream) {
          if (event.type === "content_block_start") {
            const block = event.content_block as any;
            if (block.type === "text") {
              currentText = "";
            } else if (block.type === "tool_use") {
              currentToolInfo = { id: block.id, name: block.name };
              currentToolInput = "";
            } else if (block.type === "thinking") {
              inThinkingBlock = true;
              currentThinking = "";
              yield { type: "thinking_start" };
            }
          } else if (event.type === "content_block_delta") {
            const delta = event.delta as any;
            if (delta.type === "text_delta") {
              yield { type: "text_delta", content: delta.text };
              currentText += delta.text;
            } else if (delta.type === "input_json_delta") {
              currentToolInput += delta.partial_json;
            } else if (delta.type === "thinking_delta") {
              yield { type: "thinking_delta", content: delta.thinking };
              currentThinking += delta.thinking;
            }
          } else if (event.type === "content_block_stop") {
            if (inThinkingBlock) {
              yield { type: "thinking_done", content: currentThinking };
              assistantContent.push({
                type: "thinking",
                thinking: currentThinking,
              });
              inThinkingBlock = false;
            } else if (currentText) {
              yield { type: "text", content: currentText };
              assistantContent.push({ type: "text", text: currentText });
              currentText = "";
            } else if (currentToolInfo) {
              const input = currentToolInput
                ? JSON.parse(currentToolInput)
                : {};
              const toolUseData: ToolUseInfo = { ...currentToolInfo, input };
              toolUses.push(toolUseData);
              assistantContent.push({
                type: "tool_use",
                id: toolUseData.id,
                name: toolUseData.name,
                input: toolUseData.input,
              });
              yield {
                type: "tool_use",
                id: toolUseData.id,
                name: toolUseData.name,
                input: toolUseData.input,
              };
              currentToolInfo = null;
              currentToolInput = "";
            }
          }
        }

        // Get final message for usage
        const response = await stream.finalMessage();

        // Track usage
        this.context.addUsage({
          inputTokens: response.usage.input_tokens,
          outputTokens: response.usage.output_tokens,
        });

        const currentCost = this.context.estimateCost(this.settings.model);
        yield {
          type: "usage",
          inputTokens: response.usage.input_tokens,
          outputTokens: response.usage.output_tokens,
          totalTokens:
            response.usage.input_tokens + response.usage.output_tokens,
          cumulativeTokens: this.context.totalTokens,
          estimatedCost: currentCost,
        };

        // Check cost limit
        if (
          this.settings.maxCost !== null &&
          currentCost > this.settings.maxCost
        ) {
          yield {
            type: "error",
            message: `Cost limit ($${this.settings.maxCost.toFixed(4)}) exceeded: $${currentCost.toFixed(4)}`,
          };
          yield { type: "done", stopReason: "cost_limit" };
          return;
        }

        // Add assistant message to context
        this.context.addAssistantMessage(assistantContent);

        // Check if done
        if (response.stop_reason === "end_turn") {
          yield { type: "done", stopReason: "end_turn" };
          return;
        }

        if (response.stop_reason !== "tool_use") {
          yield { type: "done", stopReason: response.stop_reason as any };
          return;
        }

        // Execute tools
        log.debug(`Executing ${toolUses.length} tool(s)`, {
          tools: toolUses.map(t => t.name),
        });

        const toolResults: ContentBlock[] = [];
        for (const toolUse of toolUses) {
          const startTime = performance.now();
          log.debug(`Tool: ${toolUse.name}`, { input: toolUse.input });

          // Collect output chunks during execution
          const outputChunks: Array<{ output: string; stream: "stdout" | "stderr" }> = [];
          const onOutput = (output: string, stream: "stdout" | "stderr") => {
            outputChunks.push({ output, stream });
          };

          let result = await this.tools.execute(
            toolUse.name,
            toolUse.input,
            { dryRun: this.settings.dryRun, executeOptions: { onOutput } }
          );

          const duration = performance.now() - startTime;
          log.debug(`Tool completed: ${toolUse.name}`, {
            durationMs: duration.toFixed(2),
            isError: result.isError,
          });

          // Check if tool is waiting for user input (AskUserQuestion)
          if (AskUserQuestionTool.isWaitingForInput(result)) {
            const { questionId, questions } = result.metadata;

            // Create the pending question promise
            const answerPromise = createPendingQuestion(questionId, questions);

            // Yield the question event
            yield {
              type: "user_question",
              id: questionId,
              questions,
            };

            // Wait for user to answer
            try {
              const answers = await answerPromise;

              // Yield the answered event
              yield {
                type: "user_question_answered",
                id: questionId,
                answers,
              };

              // Replace result with the actual answered result
              result = AskUserQuestionTool.createAnsweredResult(questions, answers);
            } catch (err) {
              result = {
                content: `Error: Question cancelled - ${err}`,
                isError: true,
              };
            }
          }

          // Emit collected tool output events
          for (const chunk of outputChunks) {
            yield {
              type: "tool_output",
              id: toolUse.id,
              name: toolUse.name,
              output: chunk.output,
              stream: chunk.stream,
            };
          }

          // For events, stringify non-string content for display
          const displayContent =
            typeof result.content === "string"
              ? result.content
              : Array.isArray(result.content)
                ? `[Image: ${result.content.length} block(s)]`
                : JSON.stringify(result.content);

          yield {
            type: "tool_result",
            id: toolUse.id,
            name: toolUse.name,
            result: displayContent,
            isError: result.isError,
            metadata: result.metadata,
          };

          // For API, pass through array content directly (supports images)
          toolResults.push({
            type: "tool_result",
            tool_use_id: toolUse.id,
            content: result.content,
            is_error: result.isError,
          });
        }

        // Add tool results to context
        this.context.addToolResults(toolResults);

        // Check if we should summarize
        if (
          this.settings.autoSummarize &&
          shouldSummarize(this.context, this.settings.summarizeThreshold)
        ) {
          yield { type: "summarizing" };
          const result = await summarizeContext(this.context, {
            apiKey: this.settings.anthropicApiKey,
            threshold: this.settings.summarizeThreshold,
            keepRecent: this.settings.summarizeKeepRecent,
          });
          if (result.summarized) {
            yield {
              type: "summarized",
              tokensReduced: result.tokensReduced,
            };
          }
        }
      } catch (error) {
        log.error("Agent loop error", {
          error: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : undefined,
        });
        yield { type: "thinking", status: "stop" };
        yield { type: "error", message: `API error: ${error}` };
        return;
      }
    }

    log.warn("Max iterations reached", { maxIterations: this.settings.maxIterations });
    yield { type: "done", stopReason: "max_iterations" };
  }

  /**
   * Reset the conversation.
   */
  reset(): void {
    this.context.clear();
  }
}
