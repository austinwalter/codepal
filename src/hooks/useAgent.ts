/**
 * React hook for managing the agent loop.
 */

import { useState, useCallback, useRef, useEffect } from "react";
import type { AgentEvent } from "../agent/events.ts";
import type { Settings } from "../config/settings.ts";
import { AgentLoop } from "../agent/loop.ts";
import { createDefaultRegistry } from "../tools/registry.ts";
import { ConversationContext } from "../agent/context.ts";
import { submitQuestionAnswer, cancelQuestion } from "../agent/question-channel.ts";
import { logger } from "../utils/logger.ts";

const log = logger.child("useAgent");

interface UseAgentOptions {
  initialContext?: ConversationContext;
}

interface UseAgentReturn {
  context: ConversationContext | null;
  isRunning: boolean;
  isInitialized: boolean;
  events: AgentEvent[];
  sendMessage: (message: string) => Promise<void>;
  reset: () => void;
  cancel: () => void;
  loadContext: (context: ConversationContext) => void;
  submitAnswer: (questionId: string, answers: Record<string, string[]>) => void;
  cancelPendingQuestion: (questionId: string) => void;
}

export function useAgent(settings: Settings, options?: UseAgentOptions): UseAgentReturn {
  const [isRunning, setIsRunning] = useState(false);
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const cancelRef = useRef(false);
  const agentRef = useRef<AgentLoop | null>(null);
  const [initialized, setInitialized] = useState(false);

  // Initialize agent
  useEffect(() => {
    (async () => {
      log.debug("Initializing agent...");
      const registry = await createDefaultRegistry({
        bashTimeoutMs: settings.bashTimeoutMs,
      });
      agentRef.current = new AgentLoop(registry, settings);

      // Load initial context if provided
      if (options?.initialContext && agentRef.current) {
        agentRef.current.context = options.initialContext;
      }

      log.debug("Agent initialized");
      setInitialized(true);
    })();
  }, []);

  const sendMessage = useCallback(async (message: string) => {
    if (!agentRef.current) {
      log.warn("sendMessage called before agent initialized");
      return;
    }
    if (isRunning) {
      log.warn("sendMessage called while already running");
      return;
    }

    setIsRunning(true);
    cancelRef.current = false;

    try {
      for await (const event of agentRef.current.run(message)) {
        if (cancelRef.current) break;
        setEvents((prev) => [...prev, event]);
      }
    } finally {
      setIsRunning(false);
    }
  }, [isRunning]);

  const reset = useCallback(() => {
    agentRef.current?.reset();
    setEvents([]);
  }, []);

  const cancel = useCallback(() => {
    cancelRef.current = true;
  }, []);

  const loadContext = useCallback((newContext: ConversationContext) => {
    if (agentRef.current) {
      agentRef.current.context = newContext;
      setEvents([]);
    }
  }, []);

  const submitAnswer = useCallback((questionId: string, answers: Record<string, string[]>) => {
    submitQuestionAnswer(questionId, answers);
  }, []);

  const cancelPendingQuestion = useCallback((questionId: string) => {
    cancelQuestion(questionId);
  }, []);

  return {
    context: agentRef.current?.context ?? null,
    isRunning,
    isInitialized: initialized,
    events,
    sendMessage,
    reset,
    cancel,
    loadContext,
    submitAnswer,
    cancelPendingQuestion,
  };
}
