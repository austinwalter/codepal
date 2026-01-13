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
import { StatusBar } from "./StatusBar.tsx";
import { Help } from "./Help.tsx";
import { TodoList } from "./TodoList.tsx";
import { useAgent } from "../hooks/useAgent.ts";
import { useStreaming } from "../hooks/useStreaming.ts";
import type { Settings } from "../config/settings.ts";
import type { Theme } from "../config/themes.ts";
import type { AgentEvent, UserQuestion as UserQuestionType, UserQuestionEvent } from "../agent/events.ts";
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
  toolName?: string;
  toolInput?: Record<string, unknown>;
  result?: string;
  isError?: boolean;
  metadata?: Record<string, unknown>;
}

export function App({ settings, theme, initialPrompt, printMode, initialContext, resumedSessionName }: AppProps) {
  const { exit } = useApp();
  const [showHelp, setShowHelp] = useState(false);
  const [messages, setMessages] = useState<MessageDisplay[]>([]);

  const { context, isRunning, events, sendMessage, reset, cancel, loadContext, submitAnswer, cancelPendingQuestion } =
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

  // Process events into message displays
  useEffect(() => {
    const latestEvent = events[events.length - 1];
    if (!latestEvent) return;

    switch (latestEvent.type) {
      case "text":
        setMessages((prev) => [
          ...prev,
          { type: "assistant", content: latestEvent.content },
        ]);
        break;
      case "tool_use":
        setMessages((prev) => [
          ...prev,
          {
            type: "tool_use",
            toolName: latestEvent.name,
            toolInput: latestEvent.input,
          },
        ]);
        break;
      case "tool_result":
        setMessages((prev) => [
          ...prev,
          {
            type: "tool_result",
            toolName: latestEvent.name,
            result: latestEvent.result,
            isError: latestEvent.isError,
            metadata: latestEvent.metadata,
          },
        ]);
        break;
      case "user_question":
        setPendingQuestion(latestEvent as UserQuestionEvent);
        break;
      case "user_question_answered":
        setPendingQuestion(null);
        break;
    }
  }, [events]);

  // Handle initial prompt
  useEffect(() => {
    if (initialPrompt) {
      setMessages([{ type: "user", content: initialPrompt }]);
      sendMessage(initialPrompt);
    }
  }, []);

  // Handle keyboard input
  useInput((input, key) => {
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
  });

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
    return (
      <Box flexDirection="column">
        {currentText && <Text>{currentText}</Text>}
        {messages
          .filter((m) => m.type === "assistant")
          .map((m, i) => (
            <Text key={i}>{m.content}</Text>
          ))}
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
          case "tool_result":
            return (
              <ToolResult
                key={i}
                theme={theme}
                name={msg.toolName!}
                result={msg.result!}
                isError={msg.isError!}
                metadata={msg.metadata}
              />
            );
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

      {/* Status bar */}
      {lastUsage && (
        <StatusBar
          theme={theme}
          tokens={lastUsage.tokens}
          cost={lastUsage.cost}
          model={settings.model}
        />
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
