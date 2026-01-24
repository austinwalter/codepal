/**
 * Main application component.
 */

import React, { useState, useEffect } from "react";
import { Box, Text, useApp, useInput } from "ink";
import { Welcome } from "./Welcome.tsx";
import { UserInput } from "./UserInput.tsx";
import { UserQuestion } from "./UserQuestion.tsx";
import { StreamingText } from "./StreamingText.tsx";
import { ThinkingIndicator } from "./ThinkingIndicator.tsx";
import { ToolUse } from "./ToolUse.tsx";
import { ToolResult } from "./ToolResult.tsx";
import { ToolOutputAccumulator } from "./ToolOutput.tsx";
import { StatusBar } from "./StatusBar.tsx";
import { Help } from "./Help.tsx";
import { TodoList } from "./TodoList.tsx";
import { DebugPanel, DebugIndicator } from "./DebugPanel.tsx";
import { logger } from "../utils/logger.ts";
import { useAgent } from "../hooks/useAgent.ts";
import { useStreaming } from "../hooks/useStreaming.ts";
import type { Settings } from "../config/settings.ts";
import type { Theme } from "../config/themes.ts";
import type { AgentEvent, UserQuestion as UserQuestionType, UserQuestionEvent, ToolOutputEvent } from "../agent/events.ts";
import { saveSession, listSessions, loadSession } from "../session/manager.ts";
import { exportToMarkdown, exportToJson } from "../session/export.ts";
import type { ConversationContext } from "../agent/context.ts";

interface AppProps {
  settings: Settings;
  theme: Theme;
  initialPrompt?: string;
  printMode?: boolean;
  initialContext?: ConversationContext;
  resumedSessionName?: string;
}

interface MessageDisplay {
  type: "user" | "assistant" | "tool_use" | "tool_result";
  content?: string;
  toolId?: string;
  toolName?: string;
  toolInput?: Record<string, unknown>;
  result?: string;
  isError?: boolean;
  metadata?: Record<string, unknown>;
  toolOutputs?: Array<{ output: string; stream: "stdout" | "stderr" }>;
}

export function App({ settings, theme, initialPrompt, printMode, initialContext, resumedSessionName }: AppProps) {
  // Log component mount
  React.useEffect(() => {
    logger.info("app", "App mounted", { printMode, hasInitialPrompt: !!initialPrompt, debug: settings.debug });
  }, []);

  const { exit } = useApp();
  const [showHelp, setShowHelp] = useState(false);
  const [showDebug, setShowDebug] = useState(false);
  const [messages, setMessages] = useState<MessageDisplay[]>([]);
  // Accumulated output per tool ID (using ref to avoid state timing issues)
  const toolOutputsRef = React.useRef<Record<string, Array<{ output: string; stream: "stdout" | "stderr" }>>>({});

  const { context, isRunning, isInitialized, events, sendMessage, reset, cancel, loadContext, submitAnswer, cancelPendingQuestion } =
    useAgent(settings, { initialContext });
  const [pendingQuestion, setPendingQuestion] = useState<UserQuestionEvent | null>(null);
  const { currentText, isThinking, isStreaming, lastUsage } =
    useStreaming(events);

  // Show resumed session message
  useEffect(() => {
    if (resumedSessionName) {
      setMessages([{ type: "assistant", content: `Resumed session: ${resumedSessionName}` }]);
    }
  }, [resumedSessionName]);

  // Track last processed event index to handle batched updates correctly
  const lastProcessedIndexRef = React.useRef(-1);

  // Process events into message displays
  useEffect(() => {
    // Process all unprocessed events, not just the latest
    const startIndex = lastProcessedIndexRef.current + 1;
    const newEvents = events.slice(startIndex);

    if (newEvents.length === 0) return;

    // Update the ref before processing to prevent re-processing
    lastProcessedIndexRef.current = events.length - 1;

    for (const event of newEvents) {
      switch (event.type) {
        case "text":
          setMessages((prev) => [
            ...prev,
            { type: "assistant", content: event.content },
          ]);
          break;
        case "tool_use":
          setMessages((prev) => [
            ...prev,
            {
              type: "tool_use",
              toolId: event.id,
              toolName: event.name,
              toolInput: event.input,
            },
          ]);
          break;
        case "tool_output":
          // Accumulate output for this tool in ref
          logger.debug("app", "Tool output received", {
            id: event.id,
            outputLen: event.output.length,
            stream: event.stream
          });
          if (!toolOutputsRef.current[event.id]) {
            toolOutputsRef.current[event.id] = [];
          }
          toolOutputsRef.current[event.id].push({ output: event.output, stream: event.stream });
          break;
        case "tool_result": {
          // Get accumulated outputs for this tool
          const outputs = toolOutputsRef.current[event.id] || [];
          logger.debug("app", "Tool result received", {
            id: event.id,
            name: event.name,
            resultLen: event.result.length,
            outputChunks: outputs.length,
          });
          setMessages((prev) => [
            ...prev,
            {
              type: "tool_result",
              toolId: event.id,
              toolName: event.name,
              result: event.result,
              isError: event.isError,
              metadata: event.metadata,
              // Include outputs directly in the message
              toolOutputs: outputs.length > 0 ? [...outputs] : undefined,
            } as MessageDisplay,
          ]);
          break;
        }
        case "user_question":
          setPendingQuestion(event as UserQuestionEvent);
          break;
        case "user_question_answered":
          setPendingQuestion(null);
          break;
      }
    }
  }, [events]);

  // Handle initial prompt - wait for agent to be initialized
  useEffect(() => {
    if (initialPrompt && isInitialized) {
      logger.debug("app", "Sending initial prompt", { promptLen: initialPrompt.length });
      setMessages([{ type: "user", content: initialPrompt }]);
      sendMessage(initialPrompt);
    }
  }, [initialPrompt, isInitialized]);

  // Handle keyboard input (only in interactive mode)
  useInput(
    (input, key) => {
      if (key.ctrl && input === "c") {
        if (isRunning) {
          cancel();
        } else {
          exit();
        }
      }
      if (key.ctrl && input === "d") {
        exit();
      }
      if (input === "?" && !isRunning) {
        setShowHelp((prev) => !prev);
      }
      // Toggle debug panel with backtick (`) when debug mode is enabled
      if (input === "`" && settings.debug && !isRunning) {
        setShowDebug((prev) => !prev);
      }
    },
    { isActive: !printMode }
  );

  const handleQuestionSubmit = (questionId: string, answers: Record<string, string[]>) => {
    submitAnswer(questionId, answers);
  };

  const handleQuestionCancel = (questionId: string) => {
    cancelPendingQuestion(questionId);
    setPendingQuestion(null);
  };

  const handleSubmit = async (value: string) => {
    // Handle slash commands
    if (value.trim() === "?") {
      setShowHelp((prev) => !prev);
      return;
    }

    if (value.toLowerCase() === "exit" || value.toLowerCase() === "quit") {
      if (settings.autoSaveSessions && context) {
        await saveSession(context, { model: settings.model });
      }
      exit();
      return;
    }

    if (value.trim() === "/reset") {
      reset();
      setMessages([]);
      return;
    }

    if (value.trim() === "/help") {
      setShowHelp(true);
      return;
    }

    if (value.trim() === "/debug") {
      if (settings.debug) {
        setShowDebug((prev) => !prev);
      } else {
        setMessages((prev) => [
          ...prev,
          { type: "assistant", content: "Debug mode not enabled. Start with --debug flag." },
        ]);
      }
      return;
    }

    if (value.trim().startsWith("/save")) {
      if (context) {
        const parts = value.trim().split(/\s+/);
        const name = parts[1];
        const path = await saveSession(context, { name, model: settings.model });
        setMessages((prev) => [
          ...prev,
          { type: "assistant", content: `Session saved: ${path}` },
        ]);
      }
      return;
    }

    if (value.trim() === "/sessions") {
      const sessions = listSessions();
      const list = sessions
        .slice(0, 10)
        .map((s) => `  ${s.id} - ${s.name} (${s.messageCount} messages)`)
        .join("\n");
      setMessages((prev) => [
        ...prev,
        { type: "assistant", content: `Saved Sessions:\n${list}` },
      ]);
      return;
    }

    if (value.trim().startsWith("/load")) {
      const parts = value.trim().split(/\s+/);
      const sessionId = parts[1];
      if (sessionId) {
        try {
          const { context: loadedContext, metadata } = loadSession(sessionId);
          loadContext(loadedContext);
          // Rebuild message display from loaded context
          const loadedMessages: MessageDisplay[] = [];
          for (const msg of loadedContext.messages) {
            if (typeof msg.content === "string") {
              loadedMessages.push({
                type: msg.role === "user" ? "user" : "assistant",
                content: msg.content,
              });
            }
          }
          setMessages([
            ...loadedMessages,
            { type: "assistant", content: `Loaded session: ${metadata.name} (${metadata.messageCount} messages)` },
          ]);
        } catch (err) {
          setMessages((prev) => [
            ...prev,
            { type: "assistant", content: `Error loading session: ${err}` },
          ]);
        }
      } else {
        setMessages((prev) => [
          ...prev,
          { type: "assistant", content: "Usage: /load <session_id>" },
        ]);
      }
      return;
    }

    if (value.trim().startsWith("/export")) {
      if (!context) {
        setMessages((prev) => [
          ...prev,
          { type: "assistant", content: "No conversation to export" },
        ]);
        return;
      }
      const parts = value.trim().split(/\s+/);
      const format = parts[1]?.toLowerCase() || "markdown";

      try {
        if (format === "json") {
          const content = exportToJson(context);
          const preview = content.slice(0, 500) + (content.length > 500 ? "..." : "");
          setMessages((prev) => [
            ...prev,
            { type: "assistant", content: `Exported as JSON:\n\`\`\`json\n${preview}\n\`\`\`` },
          ]);
        } else {
          const content = exportToMarkdown(context);
          const preview = content.slice(0, 500) + (content.length > 500 ? "..." : "");
          setMessages((prev) => [
            ...prev,
            { type: "assistant", content: `Exported as Markdown:\n${preview}` },
          ]);
        }
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          { type: "assistant", content: `Export error: ${err}` },
        ]);
      }
      return;
    }

    // Regular message
    setMessages((prev) => [...prev, { type: "user", content: value }]);
    setShowHelp(false);
    await sendMessage(value);
  };

  // Print mode - simple output
  if (printMode) {
    // Find any error events
    const errorEvent = events.find((e) => e.type === "error");
    const doneEvent = events.find((e) => e.type === "done");

    // Debug logging for print mode
    if (settings.debug) {
      logger.debug("print-mode", "Render state", {
        eventsCount: events.length,
        messagesCount: messages.length,
        isRunning,
        hasError: !!errorEvent,
        hasDone: !!doneEvent,
        currentTextLen: currentText?.length ?? 0,
      });
    }

    return (
      <Box flexDirection="column">
        {/* Show streaming text */}
        {currentText && <Text>{currentText}</Text>}

        {/* Show tool outputs and results */}
        {messages.map((m, i) => {
          if (m.type === "assistant") {
            return <Text key={i}>{m.content}</Text>;
          }
          if (m.type === "tool_result" && m.toolOutputs && m.toolOutputs.length > 0) {
            const combined = m.toolOutputs.map(o => o.output).join("");
            const lines = combined.trimEnd().split("\n").slice(-10);
            return (
              <Box key={i} flexDirection="column">
                <Text color="gray">{`[${m.toolName}]`}</Text>
                {lines.map((line, j) => (
                  <Text key={j} color="gray">{line}</Text>
                ))}
              </Box>
            );
          }
          return null;
        })}

        {/* Show errors */}
        {errorEvent && errorEvent.type === "error" && (
          <Text color="red">Error: {errorEvent.message}</Text>
        )}

        {/* Show loading state */}
        {isRunning && !currentText && !errorEvent && (
          <Text color="gray">Loading...</Text>
        )}
      </Box>
    );
  }

  return (
    <Box flexDirection="column">
      <Welcome theme={theme} cwd={process.cwd()} />

      {/* Todo list */}
      <TodoList theme={theme} />

      {/* Message history */}
      {messages.map((msg, i) => {
        switch (msg.type) {
          case "user":
            return (
              <Box key={i} marginBottom={1}>
                <Text color={theme.secondary} bold>
                  {theme.symbols.user}{" "}
                </Text>
                <Text>{msg.content}</Text>
              </Box>
            );
          case "assistant":
            return (
              <Box key={i} marginBottom={1}>
                <Text color={theme.primary} bold>
                  {theme.symbols.assistant}{" "}
                </Text>
                <Text>{msg.content}</Text>
              </Box>
            );
          case "tool_use":
            return (
              <ToolUse
                key={i}
                theme={theme}
                name={msg.toolName!}
                input={msg.toolInput!}
              />
            );
          case "tool_result": {
            return (
              <React.Fragment key={i}>
                {msg.toolOutputs && msg.toolOutputs.length > 0 && (
                  <ToolOutputAccumulator
                    theme={theme}
                    toolId={msg.toolId!}
                    toolName={msg.toolName!}
                    outputs={msg.toolOutputs}
                  />
                )}
                <ToolResult
                  theme={theme}
                  name={msg.toolName!}
                  result={msg.result!}
                  isError={msg.isError!}
                  metadata={msg.metadata}
                />
              </React.Fragment>
            );
          }
          default:
            return null;
        }
      })}

      {/* Current streaming text */}
      {isStreaming && currentText && (
        <StreamingText
          theme={theme}
          content={currentText}
          isStreaming={true}
        />
      )}

      {/* Thinking indicator */}
      {isThinking && <ThinkingIndicator theme={theme} />}

      {/* Help screen */}
      {showHelp && <Help theme={theme} />}

      {/* Debug panel */}
      {settings.debug && (
        <DebugPanel
          theme={theme}
          visible={showDebug}
          onToggle={() => setShowDebug((prev) => !prev)}
        />
      )}

      {/* Status bar with debug indicator */}
      {lastUsage && (
        <Box>
          <StatusBar
            theme={theme}
            tokens={lastUsage.tokens}
            cost={lastUsage.cost}
            model={settings.model}
          />
          {settings.debug && <DebugIndicator theme={theme} />}
        </Box>
      )}

      {/* Input or Question */}
      {pendingQuestion ? (
        <UserQuestion
          theme={theme}
          questionId={pendingQuestion.id}
          questions={pendingQuestion.questions}
          onSubmit={handleQuestionSubmit}
          onCancel={handleQuestionCancel}
        />
      ) : (
        <UserInput
          theme={theme}
          onSubmit={handleSubmit}
          disabled={isRunning}
        />
      )}
    </Box>
  );
}
