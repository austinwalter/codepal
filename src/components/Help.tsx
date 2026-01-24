/**
 * Help screen component.
 */

import React from "react";
import { Box, Text } from "ink";
import type { Theme } from "../config/themes.ts";

interface HelpProps {
  theme: Theme;
}

export function Help({ theme }: HelpProps) {
  return (
    <Box flexDirection="column" marginTop={1}>
      <Box marginBottom={1}>
        <Text color={theme.muted} bold>
          Shortcuts
        </Text>
      </Box>

      <Box marginLeft={2} flexDirection="column">
        <Text>
          <Text dimColor>ctrl+c</Text>
          <Text color={theme.muted}>   Interrupt generation</Text>
        </Text>
        <Text>
          <Text dimColor>ctrl+d</Text>
          <Text color={theme.muted}>   Exit</Text>
        </Text>
        <Text>
          <Text dimColor>↑ ↓</Text>
          <Text color={theme.muted}>      Cycle through history</Text>
        </Text>
      </Box>

      <Box marginTop={1} marginBottom={1}>
        <Text color={theme.muted} bold>
          Commands
        </Text>
      </Box>

      <Box marginLeft={2} flexDirection="column">
        <Text>
          <Text dimColor>/help</Text>
          <Text color={theme.muted}>     Show help</Text>
        </Text>
        <Text>
          <Text dimColor>/reset</Text>
          <Text color={theme.muted}>    Clear conversation</Text>
        </Text>
        <Text>
          <Text dimColor>/save</Text>
          <Text color={theme.muted}>     Save session</Text>
        </Text>
        <Text>
          <Text dimColor>/load</Text>
          <Text color={theme.muted}>     Load session</Text>
        </Text>
        <Text>
          <Text dimColor>/sessions</Text>
          <Text color={theme.muted}> List sessions</Text>
        </Text>
        <Text>
          <Text dimColor>/export</Text>
          <Text color={theme.muted}>   Export conversation</Text>
        </Text>
        <Text>
          <Text dimColor>/debug</Text>
          <Text color={theme.muted}>    Toggle debug panel (--debug mode)</Text>
        </Text>
        <Text>
          <Text dimColor>exit</Text>
          <Text color={theme.muted}>      Exit codepal</Text>
        </Text>
      </Box>

      <Box marginTop={1} marginBottom={1}>
        <Text color={theme.muted} bold>
          Debug Mode (--debug)
        </Text>
      </Box>

      <Box marginLeft={2} flexDirection="column">
        <Text>
          <Text dimColor>`</Text>
          <Text color={theme.muted}>         Toggle debug panel</Text>
        </Text>
        <Text>
          <Text dimColor>d/i/w/e</Text>
          <Text color={theme.muted}>   Filter by level (debug/info/warn/error)</Text>
        </Text>
        <Text>
          <Text dimColor>c</Text>
          <Text color={theme.muted}>         Clear debug logs</Text>
        </Text>
      </Box>
    </Box>
  );
}
