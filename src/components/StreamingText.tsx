/**
 * Streaming text display component.
 */

import React from "react";
import { Box, Text } from "ink";
import Spinner from "ink-spinner";
import type { Theme } from "../config/themes.ts";

interface StreamingTextProps {
  theme: Theme;
  content: string;
  isStreaming: boolean;
}

export function StreamingText({
  theme,
  content,
  isStreaming,
}: StreamingTextProps) {
  return (
    <Box flexDirection="row">
      <Text color={theme.primary} bold>
        {theme.symbols.assistant}{" "}
      </Text>
      <Box flexDirection="column" flexGrow={1}>
        <Text>{content}</Text>
        {isStreaming && (
          <Text color={theme.muted}>
            <Spinner type="dots" />
          </Text>
        )}
      </Box>
    </Box>
  );
}
