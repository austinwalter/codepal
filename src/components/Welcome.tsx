/**
 * Welcome banner component.
 */

import React from "react";
import { Box, Text } from "ink";
import type { Theme } from "../config/themes.ts";

interface WelcomeProps {
  theme: Theme;
  cwd: string;
}

export function Welcome({ theme, cwd }: WelcomeProps) {
  return (
    <Box flexDirection="column" marginBottom={1}>
      <Text color={theme.primary} bold>
        Codepal
      </Text>
      <Text color={theme.muted}>cwd: {cwd}</Text>
    </Box>
  );
}
