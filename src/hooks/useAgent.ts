/**
 * React hook for managing the agent loop.
 */

import { useState, useCallback, useRef, useEffect } from "react";
import type { AgentEvent } from "../agent/events.ts";
import type { Settings } from "../config/settings.ts";
import { AgentLoop } from "../agent/loop.ts";
import { createDefaultRegistry } from "../tools/registry.ts";
import type { ConversationContext } from "../agent/context.ts";

interface UseAgentReturn {
  context: ConversationContext | null;
  isRunning: boolean;
  events: AgentEvent[];
  sendMessage: (message: string) => Promise<void>;
  reset: () => void;
  cancel: () => void;
}

export function useAgent(settings: Settings): UseAgentReturn {
  const [isRunning, setIsRunning] = useState(false);
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const cancelRef = useRef(false);
  const agentRef = useRef<AgentLoop | null>(null);
  const [initialized, setInitialized] = useState(false);

  // Initialize agent
  useEffect(() => {
    (async () => {
      const registry = await createDefaultRegistry({
        bashTimeoutMs: settings.bashTimeoutMs,
      });
      agentRef.current = new AgentLoop(registry, settings);
      setInitialized(true);
    })();
  }, []);

  const sendMessage = useCallback(async (message: string) => {
    if (!agentRef.current || isRunning) return;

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

  return {
    context: agentRef.current?.context ?? null,
    isRunning,
    events,
    sendMessage,
    reset,
    cancel,
  };
}
