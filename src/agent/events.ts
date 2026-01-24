/**
 * Event types emitted by the agent loop.
 */

export interface ThinkingEvent {
  type: "thinking";
  status: "start" | "stop";
}

export interface ThinkingStartEvent {
  type: "thinking_start";
}

export interface ThinkingDeltaEvent {
  type: "thinking_delta";
  content: string;
}

export interface ThinkingDoneEvent {
  type: "thinking_done";
  content: string;
}

export interface TextDeltaEvent {
  type: "text_delta";
  content: string;
}

export interface TextEvent {
  type: "text";
  content: string;
}

export interface ToolUseEvent {
  type: "tool_use";
  id: string;
  name: string;
  input: Record<string, unknown>;
}

export interface ToolResultEvent {
  type: "tool_result";
  id: string;
  name: string;
  result: string;
  isError: boolean;
  metadata?: Record<string, unknown>;
}

export interface ToolOutputEvent {
  type: "tool_output";
  id: string;
  name: string;
  output: string;
  stream: "stdout" | "stderr";
}

export interface UsageEvent {
  type: "usage";
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  cumulativeTokens: number;
  estimatedCost: number;
}

export interface SummarizingEvent {
  type: "summarizing";
}

export interface SummarizedEvent {
  type: "summarized";
  tokensReduced?: number;
}

export interface ErrorEvent {
  type: "error";
  message: string;
}

export type StopReason = "end_turn" | "tool_use" | "max_iterations" | "cost_limit";

export interface DoneEvent {
  type: "done";
  stopReason: StopReason;
}

export interface UserQuestionOption {
  label: string;
  description?: string;
}

export interface UserQuestion {
  question: string;
  header: string;
  options: UserQuestionOption[];
  multiSelect: boolean;
}

export interface UserQuestionEvent {
  type: "user_question";
  id: string;
  questions: UserQuestion[];
}

export interface UserQuestionAnsweredEvent {
  type: "user_question_answered";
  id: string;
  answers: Record<string, string[]>;
}

export type AgentEvent =
  | ThinkingEvent
  | ThinkingStartEvent
  | ThinkingDeltaEvent
  | ThinkingDoneEvent
  | TextDeltaEvent
  | TextEvent
  | ToolUseEvent
  | ToolResultEvent
  | ToolOutputEvent
  | UsageEvent
  | SummarizingEvent
  | SummarizedEvent
  | ErrorEvent
  | DoneEvent
  | UserQuestionEvent
  | UserQuestionAnsweredEvent;
