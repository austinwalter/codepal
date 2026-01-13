/**
 * Tool result display component.
 */

import React from "react";
import { Box, Text } from "ink";
import type { Theme } from "../config/themes.ts";

interface ToolResultProps {
  theme: Theme;
  name: string;
  result: string;
  isError: boolean;
  metadata?: Record<string, unknown>;
}

function truncate(text: string, maxLength: number): string {
  const clean = text.replace(/\n/g, " ").trim();
  return clean.length > maxLength
    ? clean.slice(0, maxLength - 3) + "..."
    : clean;
}

export function ToolResult({
  theme,
  name,
  result,
  isError,
  metadata,
}: ToolResultProps) {
  if (isError) {
    return (
      <Box marginLeft={2}>
        <Text color={theme.error}>
          {theme.symbols.result} Error: {truncate(result, 100)}
        </Text>
      </Box>
    );
  }

  // Show diff for Edit tool
  if (name === "Edit" && metadata?.diff) {
    const diff = metadata.diff as string;
    const lines = diff.split("\n").slice(0, 10); // Show first 10 lines
    return (
      <Box flexDirection="column" marginLeft={2}>
        <Text color={theme.muted}>
          {theme.symbols.result} Edited {(metadata.file_path as string) || "file"}
        </Text>
        {lines.map((line, i) => {
          let color = theme.muted;
          if (line.startsWith("+") && !line.startsWith("+++")) {
            color = "green";
          } else if (line.startsWith("-") && !line.startsWith("---")) {
            color = "red";
          } else if (line.startsWith("@@")) {
            color = "cyan";
          }
          return (
            <Text key={i} color={color}>
              {line}
            </Text>
          );
        })}
      </Box>
    );
  }

  // Default: count lines or summarize
  const lines = result.trim().split("\n");
  const lineCount = lines.length;

  if (lineCount > 3) {
    return (
      <Box marginLeft={2}>
        <Text color={theme.muted}>
          {theme.symbols.result} {lineCount} lines
        </Text>
      </Box>
    );
  }

  return (
    <Box marginLeft={2}>
      <Text color={theme.muted}>
        {theme.symbols.result} {truncate(result, 80)}
      </Text>
    </Box>
  );
}
