/**
 * Error boundary component for catching and logging React errors.
 */

import React from "react";
import { Box, Text } from "ink";
import { logger } from "../utils/logger.ts";

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  override componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    logger.error("ErrorBoundary", "React component error", {
      error: error.message,
      stack: error.stack,
      componentStack: errorInfo.componentStack,
    });

    // Also write to stderr for immediate visibility
    console.error("\n[REACT ERROR]", error.message);
    console.error("Component stack:", errorInfo.componentStack);
    console.error("Full stack:", error.stack);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <Box flexDirection="column" padding={1}>
          <Text color="red" bold>
            An error occurred in the UI
          </Text>
          <Text color="red">{this.state.error?.message}</Text>
          <Box marginTop={1}>
            <Text color="gray">
              Check ~/.codepal/debug.log for details
            </Text>
          </Box>
          <Box marginTop={1}>
            <Text color="gray" dimColor>
              {this.state.error?.stack?.split("\n").slice(0, 5).join("\n")}
            </Text>
          </Box>
        </Box>
      );
    }

    return this.props.children;
  }
}
