/**
 * React hook for processing streaming events.
 */

import { useState, useEffect } from "react";
import type { AgentEvent } from "../agent/events.ts";

interface StreamingState {
  currentText: string;
  currentThinking: string;
  isThinking: boolean;
  isStreaming: boolean;
  lastUsage: {
    tokens: number;
    cost: number;
  } | null;
}

export function useStreaming(events: AgentEvent[]): StreamingState {
  const [state, setState] = useState<StreamingState>({
    currentText: "",
    currentThinking: "",
    isThinking: false,
    isStreaming: false,
    lastUsage: null,
  });

  useEffect(() => {
    // Process latest event
    const latestEvent = events[events.length - 1];
    if (!latestEvent) return;

    switch (latestEvent.type) {
      case "thinking":
        setState((prev) => ({
          ...prev,
          isThinking: latestEvent.status === "start",
        }));
        break;
      case "thinking_delta":
        setState((prev) => ({
          ...prev,
          currentThinking: prev.currentThinking + latestEvent.content,
        }));
        break;
      case "thinking_done":
        setState((prev) => ({
          ...prev,
          currentThinking: "",
          isThinking: false,
        }));
        break;
      case "text_delta":
        setState((prev) => ({
          ...prev,
          currentText: prev.currentText + latestEvent.content,
          isStreaming: true,
        }));
        break;
      case "text":
        setState((prev) => ({
          ...prev,
          currentText: "",
          isStreaming: false,
        }));
        break;
      case "usage":
        setState((prev) => ({
          ...prev,
          lastUsage: {
            tokens: latestEvent.cumulativeTokens,
            cost: latestEvent.estimatedCost,
          },
        }));
        break;
      case "done":
        setState({
          currentText: "",
          currentThinking: "",
          isThinking: false,
          isStreaming: false,
          lastUsage: state.lastUsage,
        });
        break;
    }
  }, [events]);

  return state;
}
