/**
 * Channel for managing user questions and their answers.
 * Allows the agent loop to pause and wait for user input.
 */

import type { UserQuestion } from "./events.ts";

export interface PendingQuestion {
  id: string;
  questions: UserQuestion[];
  resolve: (answers: Record<string, string[]>) => void;
  reject: (error: Error) => void;
}

/** Map of pending questions by ID */
const pendingQuestions = new Map<string, PendingQuestion>();

/**
 * Generate a unique question ID.
 */
export function generateQuestionId(): string {
  return `q_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
}

/**
 * Create a pending question and return a promise that resolves when answered.
 */
export function createPendingQuestion(
  id: string,
  questions: UserQuestion[]
): Promise<Record<string, string[]>> {
  return new Promise((resolve, reject) => {
    pendingQuestions.set(id, { id, questions, resolve, reject });
  });
}

/**
 * Submit an answer to a pending question.
 */
export function submitQuestionAnswer(
  id: string,
  answers: Record<string, string[]>
): boolean {
  const pending = pendingQuestions.get(id);
  if (!pending) {
    return false;
  }
  pending.resolve(answers);
  pendingQuestions.delete(id);
  return true;
}

/**
 * Cancel a pending question.
 */
export function cancelQuestion(id: string): boolean {
  const pending = pendingQuestions.get(id);
  if (!pending) {
    return false;
  }
  pending.reject(new Error("Question cancelled"));
  pendingQuestions.delete(id);
  return true;
}

/**
 * Get a pending question by ID.
 */
export function getPendingQuestion(id: string): PendingQuestion | undefined {
  return pendingQuestions.get(id);
}

/**
 * Check if there are any pending questions.
 */
export function hasPendingQuestions(): boolean {
  return pendingQuestions.size > 0;
}

/**
 * Clear all pending questions (for cleanup).
 */
export function clearPendingQuestions(): void {
  for (const pending of pendingQuestions.values()) {
    pending.reject(new Error("Questions cleared"));
  }
  pendingQuestions.clear();
}
