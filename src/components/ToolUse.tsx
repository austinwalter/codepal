/**
 * Tool use display component.
 */

import React from "react";
import { Box, Text } from "ink";
import type { Theme } from "../config/themes.ts";

interface ToolUseProps {
  theme: Theme;
  name: string;
  input: Record<string, unknown>;
}

function formatParams(input: Record<string, unknown>): string {
  return Object.entries(input)
    .map(([key, value]) => {
      let strValue: string;
      if (typeof value === "string") {
        strValue =
          value.length > 40
            ? `"${value.slice(0, 40)}..."`
            : `"${value}"`;
      } else {
        const json = JSON.stringify(value);
        strValue = json.length > 40 ? json.slice(0, 40) + "..." : json;
      }
      return `${key}=${strValue}`;
    })
    .join(", ");
}

export function ToolUse({ theme, name, input }: ToolUseProps) {
  return (
    <Box>
      <Text color={theme.primary} bold>
        {theme.symbols.assistant}{" "}
      </Text>
      <Text bold>{name}</Text>
      <Text color={theme.muted}>({formatParams(input)})</Text>
    </Box>
  );
}
