/**
 * Thinking indicator with elapsed time.
 */

import React, { useState, useEffect } from "react";
import { Box, Text } from "ink";
import Spinner from "ink-spinner";
import type { Theme } from "../config/themes.ts";

interface ThinkingIndicatorProps {
  theme: Theme;
  message?: string;
}

export function ThinkingIndicator({
  theme,
  message = "Thinking...",
}: ThinkingIndicatorProps) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setElapsed((e) => e + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <Box>
      <Text color={theme.warning}>
        <Spinner type="dots" />
      </Text>
      <Text color={theme.muted}>
        {" "}
        {message} ({elapsed}s)
      </Text>
    </Box>
  );
}
