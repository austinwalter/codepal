/**
 * Tool output display component for streaming bash output.
 */

import React from "react";
import { Box, Text } from "ink";
import type { Theme } from "../config/themes.ts";

interface ToolOutputProps {
  theme: Theme;
  toolName: string;
  output: string;
  stream: "stdout" | "stderr";
}

export function ToolOutput({ theme, toolName, output, stream }: ToolOutputProps) {
  // Truncate long output for display
  const maxLines = 5;
  const lines = output.trimEnd().split("\n");
  const displayLines = lines.slice(-maxLines);
  const hiddenCount = lines.length - displayLines.length;

  const color = stream === "stderr" ? theme.warning : theme.muted;

  return (
    <Box flexDirection="column" marginLeft={2}>
      {hiddenCount > 0 && (
        <Text color={theme.muted} dimColor>
          ... {hiddenCount} more line{hiddenCount > 1 ? "s" : ""} ...
        </Text>
      )}
      {displayLines.map((line, i) => (
        <Text key={i} color={color}>
          {line}
        </Text>
      ))}
    </Box>
  );
}

interface ToolOutputAccumulatorProps {
  theme: Theme;
  toolId: string;
  toolName: string;
  outputs: Array<{ output: string; stream: "stdout" | "stderr" }>;
}

/**
 * Displays accumulated output from a tool execution.
 * Combines all chunks and shows a truncated view.
 */
export function ToolOutputAccumulator({ theme, toolId, toolName, outputs }: ToolOutputAccumulatorProps) {
  if (outputs.length === 0) return null;

  // Combine all outputs
  const combined = outputs.map(o => o.output).join("");
  const hasStderr = outputs.some(o => o.stream === "stderr");

  // Truncate for display
  const maxLines = 8;
  const lines = combined.trimEnd().split("\n");
  const displayLines = lines.slice(-maxLines);
  const hiddenCount = lines.length - displayLines.length;

  return (
    <Box flexDirection="column" marginLeft={2} marginBottom={1}>
      <Text color={theme.muted} dimColor>
        Output:
      </Text>
      {hiddenCount > 0 && (
        <Text color={theme.muted} dimColor>
          ... {hiddenCount} line{hiddenCount > 1 ? "s" : ""} hidden ...
        </Text>
      )}
      {displayLines.map((line, i) => (
        <Text key={i} color={hasStderr ? theme.warning : theme.muted}>
          {line}
        </Text>
      ))}
    </Box>
  );
}
