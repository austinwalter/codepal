/**
 * AskUserQuestion tool - pauses the agent to ask the user interactive questions.
 */

import { Tool, type ToolResult, type JSONSchema } from "./base.ts";
import type { UserQuestion } from "../agent/events.ts";
import { generateQuestionId } from "../agent/question-channel.ts";

export interface QuestionOption {
  label: string;
  description?: string;
}

export interface QuestionInput {
  question: string;
  header: string;
  options: QuestionOption[];
  multiSelect: boolean;
}

/** Metadata returned when the tool needs user input */
export interface WaitingForInputMetadata {
  waitingForInput: true;
  questionId: string;
  questions: UserQuestion[];
  [key: string]: unknown;
}

export class AskUserQuestionTool extends Tool {
  readonly name = "AskUserQuestion";

  readonly description = `Ask the user interactive questions with multiple choice options.

Use this tool when you need to:
- Gather user preferences or requirements
- Clarify ambiguous instructions
- Get decisions on implementation choices
- Offer choices about which direction to take

Guidelines:
- Use 2-4 options per question
- Users can always select "Other" to provide custom input
- Use multiSelect: true when multiple answers are valid
- Keep questions clear and specific`;

  readonly inputSchema: JSONSchema = {
    type: "object",
    properties: {
      questions: {
        type: "array",
        description: "Questions to ask the user (1-4 questions)",
        items: {
          type: "object",
          properties: {
            question: {
              type: "string",
              description: "The complete question to ask the user",
            },
            header: {
              type: "string",
              description: "Short label displayed as a chip/tag (max 12 chars)",
            },
            options: {
              type: "array",
              description: "The available choices (2-4 options)",
              items: {
                type: "object",
                properties: {
                  label: {
                    type: "string",
                    description: "The display text for this option",
                  },
                  description: {
                    type: "string",
                    description: "Optional explanation of what this option means",
                  },
                },
                required: ["label"],
              },
            },
            multiSelect: {
              type: "boolean",
              description: "Allow multiple selections (default: false)",
              default: false,
            },
          },
          required: ["question", "header", "options", "multiSelect"],
        },
      },
    },
    required: ["questions"],
  };

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    const questionsInput = input.questions as QuestionInput[];

    // Validate input
    if (!questionsInput || questionsInput.length === 0) {
      return this.error("At least one question is required");
    }

    if (questionsInput.length > 4) {
      return this.error("Maximum 4 questions allowed");
    }

    for (const q of questionsInput) {
      if (!q.options || q.options.length < 2) {
        return this.error(`Question "${q.header}" must have at least 2 options`);
      }
      if (q.options.length > 4) {
        return this.error(`Question "${q.header}" can have at most 4 options`);
      }
    }

    // Generate question ID
    const questionId = generateQuestionId();

    // Convert input to UserQuestion format
    const questions: UserQuestion[] = questionsInput.map((q) => ({
      question: q.question,
      header: q.header,
      options: q.options.map((o) => ({
        label: o.label,
        description: o.description,
      })),
      multiSelect: q.multiSelect ?? false,
    }));

    // Return a "waiting" result - the loop will handle the pause/resume
    const metadata: WaitingForInputMetadata = {
      waitingForInput: true,
      questionId,
      questions,
    };

    return this.success("Waiting for user input...", metadata);
  }

  /**
   * Check if a tool result indicates it's waiting for user input.
   */
  static isWaitingForInput(result: ToolResult): result is ToolResult & { metadata: WaitingForInputMetadata } {
    return result.metadata?.waitingForInput === true;
  }

  /**
   * Create the final result after user has answered.
   */
  static createAnsweredResult(
    questions: UserQuestion[],
    answers: Record<string, string[]>
  ): ToolResult {
    const responseLines: string[] = [];
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i]!;
      const answer = answers[q.header] ?? answers[`q${i}`] ?? [];
      responseLines.push(`${q.header}: ${answer.join(", ")}`);
    }

    return {
      content: `User answered:\n${responseLines.join("\n")}`,
      isError: false,
      metadata: { answers },
    };
  }
}
