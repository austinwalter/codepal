/**
 * User input component with prompt and history support.
 */

import React, { useState, useRef, useEffect } from "react";
import { Box, Text, useInput } from "ink";
import TextInput from "ink-text-input";
import type { Theme } from "../config/themes.ts";
import { logger } from "../utils/logger.ts";

const log = logger.child("UserInput");

interface UserInputProps {
  theme: Theme;
  onSubmit: (value: string) => void;
  disabled?: boolean;
}

export function UserInput({ theme, onSubmit, disabled }: UserInputProps) {
  const [value, setValue] = useState("");
  const historyRef = useRef<string[]>([]);
  const historyIndexRef = useRef(-1);
  const tempInputRef = useRef("");

  // Track mount/unmount for debugging
  useEffect(() => {
    log.debug("Mounted", { disabled });
    return () => {
      log.debug("Unmounting");
    };
  }, []);

  // Track disabled state changes
  useEffect(() => {
    log.debug("Disabled state changed", { disabled });
  }, [disabled]);

  // Check if stdin supports raw mode (TTY)
  const isRawModeSupported = process.stdin.isTTY ?? false;

  // Handle up/down arrow for history - only if raw mode is supported
  useInput(
    (input, key) => {
      if (disabled) return;

      if (key.upArrow && historyRef.current.length > 0) {
        // Going up in history
        if (historyIndexRef.current === -1) {
          // Save current input
          tempInputRef.current = value;
          historyIndexRef.current = historyRef.current.length - 1;
        } else if (historyIndexRef.current > 0) {
          historyIndexRef.current--;
        }
        setValue(historyRef.current[historyIndexRef.current] || "");
      } else if (key.downArrow) {
        // Going down in history
        if (historyIndexRef.current >= 0) {
          historyIndexRef.current++;
          if (historyIndexRef.current >= historyRef.current.length) {
            // Back to current input
            historyIndexRef.current = -1;
            setValue(tempInputRef.current);
          } else {
            setValue(historyRef.current[historyIndexRef.current] || "");
          }
        }
      }
    },
    { isActive: isRawModeSupported && !disabled }
  );

  const handleSubmit = (input: string) => {
    if (input.trim()) {
      // Add to history (avoid duplicates)
      if (historyRef.current[historyRef.current.length - 1] !== input) {
        historyRef.current.push(input);
        // Keep history limited to 100 entries
        if (historyRef.current.length > 100) {
          historyRef.current.shift();
        }
      }
      historyIndexRef.current = -1;
      tempInputRef.current = "";
      onSubmit(input);
      setValue("");
    }
  };

  // Don't render TextInput if raw mode is not supported (no TTY)
  // This prevents errors when running in non-interactive environments
  if (!isRawModeSupported) {
    return (
      <Box flexDirection="column" marginTop={1}>
        <Text color={theme.muted}>(Non-interactive mode - no TTY)</Text>
      </Box>
    );
  }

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
      {!disabled && (
        <Box marginLeft={2}>
          <Text color={theme.muted} dimColor>
            ? for shortcuts
          </Text>
        </Box>
      )}
    </Box>
  );
}
