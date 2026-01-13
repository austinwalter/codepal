/**
 * User input component with prompt.
 */

import React, { useState } from "react";
import { Box, Text, useInput } from "ink";
import TextInput from "ink-text-input";
import type { Theme } from "../config/themes.ts";

interface UserInputProps {
  theme: Theme;
  onSubmit: (value: string) => void;
  disabled?: boolean;
}

export function UserInput({ theme, onSubmit, disabled }: UserInputProps) {
  const [value, setValue] = useState("");

  const handleSubmit = (input: string) => {
    if (input.trim()) {
      onSubmit(input);
      setValue("");
    }
  };

  return (
    <Box flexDirection="column" marginTop={1}>
      <Box>
        <Text color={theme.secondary} bold>
          {theme.symbols.user}{" "}
        </Text>
        {disabled ? (
          <Text color={theme.muted}>Waiting...</Text>
        ) : (
          <TextInput
            value={value}
            onChange={setValue}
            onSubmit={handleSubmit}
            placeholder="Type a message..."
          />
        )}
      </Box>
      <Box marginLeft={2}>
        <Text color={theme.muted} dimColor>
          ? for shortcuts
        </Text>
      </Box>
    </Box>
  );
}
