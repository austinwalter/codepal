/**
 * Debug panel component for displaying logs and diagnostics in the UI.
 * Toggle with Ctrl+D when debug mode is enabled.
 */

import React, { useState, useEffect, useRef } from "react";
import { Box, Text, useInput } from "ink";
import type { Theme } from "../config/themes.ts";
import { logger, type LogEntry } from "../utils/logger.ts";

interface DebugPanelProps {
  theme: Theme;
  visible: boolean;
  onToggle: () => void;
  maxLines?: number;
}

const LEVEL_COLORS: Record<string, string> = {
  debug: "cyan",
  info: "green",
  warn: "yellow",
  error: "red",
};

export function DebugPanel({
  theme,
  visible,
  onToggle,
  maxLines = 15,
}: DebugPanelProps) {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [filter, setFilter] = useState<string | null>(null);
  const scrollRef = useRef(0);

  // Subscribe to log entries
  useEffect(() => {
    // Get existing buffer
    setLogs(logger.getBuffer());

    // Subscribe to new entries
    const unsubscribe = logger.subscribe((entry) => {
      setLogs((prev) => {
        const updated = [...prev, entry];
        // Keep last 100 entries for UI
        return updated.slice(-100);
      });
    });

    return unsubscribe;
  }, []);

  // Handle keyboard input for panel controls
  useInput((input, key) => {
    if (!visible) return;

    // Filter by level
    if (input === "d") setFilter(filter === "debug" ? null : "debug");
    if (input === "i") setFilter(filter === "info" ? null : "info");
    if (input === "w") setFilter(filter === "warn" ? null : "warn");
    if (input === "e") setFilter(filter === "error" ? null : "error");

    // Clear logs
    if (input === "c") {
      logger.clearBuffer();
      setLogs([]);
    }

    // Scroll
    if (key.upArrow) scrollRef.current = Math.max(0, scrollRef.current - 1);
    if (key.downArrow) scrollRef.current = Math.min(logs.length - maxLines, scrollRef.current + 1);
  });

  if (!visible) {
    return null;
  }

  // Filter logs
  const filteredLogs = filter
    ? logs.filter((log) => log.level === filter)
    : logs;

  // Get visible slice
  const visibleLogs = filteredLogs.slice(
    Math.max(0, filteredLogs.length - maxLines - scrollRef.current),
    filteredLogs.length - scrollRef.current
  );

  return (
    <Box
      flexDirection="column"
      borderStyle="single"
      borderColor={theme.muted}
      paddingX={1}
      marginY={1}
    >
      {/* Header */}
      <Box justifyContent="space-between" marginBottom={1}>
        <Box>
          <Text bold color={theme.primary}>
            Debug Panel
          </Text>
          <Text color={theme.muted}> ({filteredLogs.length} entries)</Text>
        </Box>
        <Box>
          <Text color={theme.muted} dimColor>
            [d]ebug [i]nfo [w]arn [e]rror [c]lear | Filter: {filter ?? "all"}
          </Text>
        </Box>
      </Box>

      {/* Log entries */}
      {visibleLogs.length === 0 ? (
        <Text color={theme.muted} dimColor>
          No log entries{filter ? ` matching "${filter}"` : ""}
        </Text>
      ) : (
        visibleLogs.map((entry, index) => (
          <LogLine key={index} entry={entry} theme={theme} />
        ))
      )}

      {/* Footer */}
      <Box marginTop={1}>
        <Text color={theme.muted} dimColor>
          Ctrl+Shift+D to close | Up/Down to scroll
        </Text>
      </Box>
    </Box>
  );
}

function LogLine({ entry, theme }: { entry: LogEntry; theme: Theme }) {
  const time = entry.timestamp.split("T")[1]?.slice(0, 12) ?? "";
  const levelColor = LEVEL_COLORS[entry.level] ?? theme.muted;

  // Truncate message for display
  const maxMsgLen = 80;
  const message = entry.message.length > maxMsgLen
    ? entry.message.slice(0, maxMsgLen) + "..."
    : entry.message;

  return (
    <Box>
      <Text color={theme.muted} dimColor>
        {time}{" "}
      </Text>
      <Text color={levelColor} bold>
        {entry.level.slice(0, 1).toUpperCase()}{" "}
      </Text>
      <Text color={theme.accent}>[{entry.category}]</Text>
      <Text> {message}</Text>
      {entry.data !== undefined && (
        <Text color={theme.muted} dimColor>
          {" "}
          {String(typeof entry.data === "object" ? JSON.stringify(entry.data).slice(0, 40) : entry.data)}
        </Text>
      )}
    </Box>
  );
}

/**
 * Compact debug indicator that shows in the status bar.
 */
export function DebugIndicator({ theme }: { theme: Theme }) {
  const [errorCount, setErrorCount] = useState(0);
  const [warnCount, setWarnCount] = useState(0);

  useEffect(() => {
    const unsubscribe = logger.subscribe((entry) => {
      if (entry.level === "error") setErrorCount((c) => c + 1);
      if (entry.level === "warn") setWarnCount((c) => c + 1);
    });
    return unsubscribe;
  }, []);

  if (!logger.isDebugEnabled()) {
    return null;
  }

  return (
    <Box>
      <Text color={theme.muted}> | </Text>
      <Text color="cyan">DBG</Text>
      {warnCount > 0 && (
        <Text color="yellow"> {warnCount}W</Text>
      )}
      {errorCount > 0 && (
        <Text color="red"> {errorCount}E</Text>
      )}
    </Box>
  );
}
