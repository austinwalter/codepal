/**
 * Status bar showing token usage and cost.
 */

import React from "react";
import { Box, Text } from "ink";
import type { Theme } from "../config/themes.ts";

interface StatusBarProps {
  theme: Theme;
  tokens: number;
  cost: number;
  model?: string;
}

export function StatusBar({ theme, tokens, cost, model }: StatusBarProps) {
  return (
    <Box marginTop={1}>
      <Text color={theme.muted}>
        ◈ {tokens.toLocaleString()} tokens (~${cost.toFixed(4)})
        {model && ` | ${model}`}
      </Text>
    </Box>
  );
}
