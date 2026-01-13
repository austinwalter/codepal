/**
 * Theme definitions for terminal UI.
 */

export interface Theme {
  name: string;
  /** Primary color for headers and emphasis */
  primary: string;
  /** Secondary color for user input */
  secondary: string;
  /** Accent color for highlights */
  accent: string;
  /** Error color */
  error: string;
  /** Warning color */
  warning: string;
  /** Success color */
  success: string;
  /** Muted/dim color */
  muted: string;
  /** Code highlighting theme for syntax */
  codeTheme: string;
  /** Symbols used in UI */
  symbols: {
    user: string;
    assistant: string;
    result: string;
    thinking: string;
    question: string;
  };
}

export const THEMES: Record<string, Theme> = {
  default: {
    name: "default",
    primary: "blue",
    secondary: "green",
    accent: "cyan",
    error: "red",
    warning: "yellow",
    success: "green",
    muted: "gray",
    codeTheme: "monokai",
    symbols: {
      user: "❯",
      assistant: "⏺",
      result: "⎿",
      thinking: "✻",
      question: "?",
    },
  },
  dark: {
    name: "dark",
    primary: "blueBright",
    secondary: "greenBright",
    accent: "cyanBright",
    error: "redBright",
    warning: "yellowBright",
    success: "greenBright",
    muted: "gray",
    codeTheme: "dracula",
    symbols: {
      user: "❯",
      assistant: "⏺",
      result: "⎿",
      thinking: "✻",
      question: "?",
    },
  },
  light: {
    name: "light",
    primary: "blue",
    secondary: "green",
    accent: "cyan",
    error: "red",
    warning: "yellow",
    success: "green",
    muted: "blackBright",
    codeTheme: "friendly",
    symbols: {
      user: "❯",
      assistant: "⏺",
      result: "⎿",
      thinking: "✻",
      question: "?",
    },
  },
  minimal: {
    name: "minimal",
    primary: "white",
    secondary: "white",
    accent: "white",
    error: "red",
    warning: "yellow",
    success: "green",
    muted: "gray",
    codeTheme: "bw",
    symbols: {
      user: ">",
      assistant: "*",
      result: "-",
      thinking: "~",
      question: "?",
    },
  },
};

/**
 * Get a theme by name.
 */
export function getTheme(name: string): Theme {
  return THEMES[name] ?? THEMES["default"]!;
}
