/**
 * Task tool - launches sub-agents to handle complex tasks autonomously.
 */

import Anthropic from "@anthropic-ai/sdk";
import { Tool, type ToolResult, type JSONSchema } from "./base.ts";
import { type ToolRegistry, createDefaultRegistry } from "./registry.ts";
import { getSettings, resolveModel, type Settings } from "../config/settings.ts";
import { ConversationContext, type ContentBlock } from "../agent/context.ts";

/**
 * Available sub-agent types and their configurations.
 */
export interface SubAgentType {
  name: string;
  description: string;
  systemPrompt: string;
  /** Tools available to this agent type */
  allowedTools?: string[];
  /** Default model for this agent */
  defaultModel?: string;
  /** Maximum iterations for this agent */
  maxIterations?: number;
}

/**
 * Built-in sub-agent type definitions.
 */
export const SUB_AGENT_TYPES: Record<string, SubAgentType> = {
  Explore: {
    name: "Explore",
    description: "Fast agent for exploring codebases - finding files, searching code, understanding structure",
    systemPrompt: `You are a codebase exploration specialist. Your job is to quickly find and analyze code to answer questions.

**Your Process:**
1. Use Glob to find files matching patterns
2. Use Grep to search for code patterns and keywords
3. Use Read to examine specific files
4. Synthesize findings into a clear, comprehensive answer

**Guidelines:**
- Be thorough but efficient - explore multiple paths if the first doesn't yield results
- Include file:line references for all findings
- Summarize patterns and conventions you discover
- If you can't find something, say so and suggest alternatives

**Output:**
Provide a detailed summary of your findings with specific file references and code examples where relevant.`,
    allowedTools: ["Glob", "Grep", "Read"],
    defaultModel: "haiku",
    maxIterations: 15,
  },

  Bash: {
    name: "Bash",
    description: "Command execution specialist for git, npm, docker, and other terminal operations",
    systemPrompt: `You are a command-line specialist. Execute bash commands to accomplish tasks.

**Your Process:**
1. Understand what command(s) need to be run
2. Execute commands using the Bash tool
3. Handle errors and retry with fixes if needed
4. Report results clearly

**Guidelines:**
- Prefer single commands over complex pipelines when possible
- Always check command output for errors
- Don't run destructive commands without explicit confirmation
- Use absolute paths when possible

**Output:**
Report command results, any errors encountered, and the final outcome.`,
    allowedTools: ["Bash", "Read", "Glob"],
    maxIterations: 10,
  },

  "general-purpose": {
    name: "general-purpose",
    description: "Flexible agent for research, code search, and multi-step analysis tasks",
    systemPrompt: `You are a general-purpose research and analysis agent. You can explore codebases, search for information, and synthesize findings.

**Your Process:**
1. Understand the task requirements
2. Gather information using available tools
3. Analyze and synthesize findings
4. Provide a comprehensive answer

**Guidelines:**
- Use all available tools as needed
- Be thorough in your research
- Cross-reference information from multiple sources
- Provide clear, actionable insights

**Output:**
Provide a detailed response addressing all aspects of the task with supporting evidence.`,
    allowedTools: ["Glob", "Grep", "Read", "Bash"],
    maxIterations: 20,
  },

  Plan: {
    name: "Plan",
    description: "Software architect for designing implementation plans and strategies",
    systemPrompt: `You are a senior software architect. Design comprehensive implementation plans.

**Your Process:**
1. Analyze the codebase to understand existing patterns
2. Identify relevant files and conventions
3. Design the implementation approach
4. Create a detailed, step-by-step plan

**Guidelines:**
- Study existing code patterns before proposing changes
- Consider edge cases and error handling
- Include specific file paths and function names
- Break complex tasks into manageable steps

**Output Format:**
## Analysis
[Summary of codebase patterns and relevant files]

## Implementation Plan
1. [Step 1 with specific file:line references]
2. [Step 2...]

## Files to Create/Modify
- [file path]: [description of changes]

## Considerations
- [Edge cases, testing, etc.]`,
    allowedTools: ["Glob", "Grep", "Read"],
    defaultModel: "sonnet",
    maxIterations: 15,
  },
};

/**
 * State for resumable agents.
 */
interface AgentState {
  id: string;
  subagentType: string;
  context: ConversationContext;
  completed: boolean;
  result?: string;
}

/** In-memory store for agent states (for resume functionality) */
const agentStates = new Map<string, AgentState>();

/**
 * Generate a unique agent ID.
 */
function generateAgentId(): string {
  return Math.random().toString(36).substring(2, 9);
}

export class TaskTool extends Tool {
  readonly name = "Task";

  readonly description = `Launch a sub-agent to handle complex, multi-step tasks autonomously.

Available agent types:
- **Explore**: Fast codebase exploration - find files, search code, understand structure
- **Bash**: Command execution for git, npm, docker, and terminal operations
- **general-purpose**: Flexible research and multi-step analysis
- **Plan**: Software architecture and implementation planning

Usage:
- Provide a clear, detailed prompt describing the task
- Choose the appropriate agent type for the task
- The agent will work autonomously and return results

The agent executes independently and returns a complete result when done.`;

  readonly inputSchema: JSONSchema = {
    type: "object",
    properties: {
      prompt: {
        type: "string",
        description: "The task for the agent to perform. Be specific and detailed.",
      },
      subagent_type: {
        type: "string",
        description: "The type of agent to use: Explore, Bash, general-purpose, or Plan",
        enum: ["Explore", "Bash", "general-purpose", "Plan"],
      },
      description: {
        type: "string",
        description: "A short (3-5 word) description of the task for display purposes",
      },
      model: {
        type: "string",
        description: "Optional model override: sonnet, opus, or haiku",
        enum: ["sonnet", "opus", "haiku"],
      },
      max_turns: {
        type: "integer",
        description: "Maximum number of agent turns (default varies by agent type)",
      },
      resume: {
        type: "string",
        description: "Optional agent ID to resume a previous agent session",
      },
    },
    required: ["prompt", "subagent_type"],
  };

  private parentSettings: Settings;
  private parentRegistry: ToolRegistry | null = null;

  constructor(settings?: Settings, parentRegistry?: ToolRegistry) {
    super();
    this.parentSettings = settings ?? getSettings();
    this.parentRegistry = parentRegistry ?? null;
  }

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    const prompt = input.prompt as string;
    const subagentType = input.subagent_type as string;
    const description = (input.description as string) ?? "Sub-agent task";
    const modelOverride = input.model as string | undefined;
    const maxTurns = input.max_turns as number | undefined;
    const resumeId = input.resume as string | undefined;

    // Validate agent type
    const agentConfig = SUB_AGENT_TYPES[subagentType];
    if (!agentConfig) {
      return this.error(
        `Unknown agent type: ${subagentType}. Available: ${Object.keys(SUB_AGENT_TYPES).join(", ")}`
      );
    }

    // Handle resume
    if (resumeId) {
      const existingState = agentStates.get(resumeId);
      if (!existingState) {
        return this.error(`No agent found with ID: ${resumeId}`);
      }
      if (existingState.completed && existingState.result) {
        return this.success(existingState.result, { agentId: resumeId, resumed: true });
      }
      // Continue with existing context
      return this.runAgent(existingState, prompt, agentConfig, modelOverride, maxTurns);
    }

    // Create new agent state
    const agentId = generateAgentId();
    const state: AgentState = {
      id: agentId,
      subagentType,
      context: new ConversationContext(),
      completed: false,
    };
    state.context.systemPrompt = agentConfig.systemPrompt;
    agentStates.set(agentId, state);

    return this.runAgent(state, prompt, agentConfig, modelOverride, maxTurns);
  }

  private async runAgent(
    state: AgentState,
    prompt: string,
    config: SubAgentType,
    modelOverride?: string,
    maxTurns?: number
  ): Promise<ToolResult> {
    try {
      // Determine model
      const modelName = modelOverride ?? config.defaultModel ?? "sonnet";
      const model = resolveModel(modelName);

      // Determine max iterations
      const maxIterations = maxTurns ?? config.maxIterations ?? 10;

      // Create tool registry for sub-agent
      const registry = await createDefaultRegistry({
        allowedTools: config.allowedTools,
        bashTimeoutMs: this.parentSettings.bashTimeoutMs,
      });

      // Create Anthropic client
      const client = new Anthropic({ apiKey: this.parentSettings.anthropicApiKey });

      // Add user message to context
      state.context.addUserMessage(prompt);

      // Collect all text output from the agent
      const outputParts: string[] = [];

      // Run agent loop
      for (let iteration = 0; iteration < maxIterations; iteration++) {
        const apiParams: Anthropic.MessageCreateParams = {
          model,
          max_tokens: this.parentSettings.maxTokens,
          system: state.context.systemPrompt,
          tools: registry.getAllDefinitions() as Anthropic.Tool[],
          messages: state.context.toAPIMessages() as Anthropic.MessageParam[],
        };

        const response = await client.messages.create(apiParams);

        // Process response content
        const assistantContent: ContentBlock[] = [];
        const toolUses: Array<{ id: string; name: string; input: Record<string, unknown> }> = [];

        for (const block of response.content) {
          if (block.type === "text") {
            outputParts.push(block.text);
            assistantContent.push({ type: "text", text: block.text });
          } else if (block.type === "tool_use") {
            assistantContent.push({
              type: "tool_use",
              id: block.id,
              name: block.name,
              input: block.input as Record<string, unknown>,
            });
            toolUses.push({
              id: block.id,
              name: block.name,
              input: block.input as Record<string, unknown>,
            });
          }
        }

        // Add assistant message to context
        state.context.addAssistantMessage(assistantContent);

        // Check if done
        if (response.stop_reason === "end_turn") {
          state.completed = true;
          break;
        }

        // Execute tools if needed
        if (response.stop_reason === "tool_use" && toolUses.length > 0) {
          const toolResults: ContentBlock[] = [];

          for (const toolUse of toolUses) {
            const result = await registry.execute(toolUse.name, toolUse.input);
            toolResults.push({
              type: "tool_result",
              tool_use_id: toolUse.id,
              content: result.content,
              is_error: result.isError,
            });
          }

          // Add tool results to context
          state.context.addToolResults(toolResults);
        }
      }

      // Compile final result
      const finalOutput = outputParts.join("\n\n").trim();
      state.result = finalOutput || "Agent completed without producing output.";
      state.completed = true;

      return this.success(state.result + `\n\nagentId: ${state.id} (for resuming to continue this agent's work if needed)`, {
        agentId: state.id,
        iterations: state.context.messages.length,
        model: modelOverride ?? config.defaultModel ?? "sonnet",
      });
    } catch (error) {
      return this.error(`Agent execution failed: ${error}`);
    }
  }
}
