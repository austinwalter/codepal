#!/usr/bin/env bun
/**
 * Codepal - AI coding assistant CLI
 *
 * Usage:
 *   codepal                     Interactive mode
 *   codepal "prompt"            Start with a prompt
 *   codepal -p "prompt"         Print response and exit
 *   echo "prompt" | codepal     Pipe input
 */

import React from "react";
import { render } from "ink";
import { App } from "./components/App.tsx";
import { getSettings, resolveModel, saveConfig, getApiKey } from "./config/settings.ts";
import { getTheme } from "./config/themes.ts";
import { getLatestSessionId, loadSession } from "./session/manager.ts";
import type { ConversationContext } from "./agent/context.ts";

// Parse command line arguments
function parseArgs() {
  const args = process.argv.slice(2);
  const options: Record<string, string | boolean | undefined> = {};
  const positional: string[] = [];

  let i = 0;
  while (i < args.length) {
    const arg = args[i]!;

    if (arg === "-p" || arg === "--print") {
      options.print = true;
    } else if (arg === "--model" || arg === "-m") {
      options.model = args[++i];
    } else if (arg === "--theme") {
      options.theme = args[++i];
    } else if (arg === "--thinking") {
      options.thinking = true;
    } else if (arg === "--no-thinking") {
      options.thinking = false;
    } else if (arg === "--thinking-budget") {
      options.thinkingBudget = args[++i];
    } else if (arg === "--max-cost") {
      options.maxCost = args[++i];
    } else if (arg === "--max-turns") {
      options.maxTurns = args[++i];
    } else if (arg === "--dry-run") {
      options.dryRun = true;
    } else if (arg === "--json") {
      options.json = true;
      options.print = true;
    } else if (arg === "--continue" || arg === "-c") {
      options.continue = true;
    } else if (arg === "--resume") {
      options.resume = args[++i];
    } else if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else if (arg === "--version" || arg === "-v") {
      options.version = true;
    } else if (arg === "configure") {
      options.configure = true;
    } else if (arg === "doctor") {
      options.doctor = true;
    } else if (arg === "tools") {
      options.tools = true;
    } else if (!arg.startsWith("-")) {
      positional.push(arg);
    }

    i++;
  }

  return { options, positional };
}

function printHelp() {
  console.log(`
Codepal - AI coding assistant CLI

Usage:
  codepal                         Interactive mode
  codepal "prompt"                Start with a prompt
  codepal -p "prompt"             Print response and exit
  echo "prompt" | codepal         Pipe input

Options:
  -p, --print                     Print mode (non-interactive)
  -m, --model <name>              Model to use (sonnet, opus, haiku)
  --theme <name>                  Theme (default, dark, light, minimal)
  --thinking                      Enable extended thinking
  --thinking-budget <tokens>      Thinking budget (default: 10000)
  --max-cost <usd>                Maximum cost limit
  --max-turns <n>                 Maximum agent iterations
  --dry-run                       Preview changes without executing
  --json                          Output as JSON (forces print mode)
  -c, --continue                  Resume most recent session
  --resume <id>                   Resume specific session
  -h, --help                      Show this help
  -v, --version                   Show version

Commands:
  configure                       Configure API key
  doctor                          Check installation health
  tools                           List available tools

Session Commands (interactive):
  /reset                          Clear conversation
  /save [name]                    Save session
  /load <id>                      Load session
  /sessions                       List sessions
  /export [format]                Export (markdown, json)
  exit                            Exit codepal
`);
}

function printVersion() {
  console.log("codepal 0.1.0");
}

async function configure() {
  const readline = await import("readline");
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise<void>((resolve) => {
    rl.question("Enter your Anthropic API key: ", (apiKey) => {
      rl.close();
      if (apiKey.trim()) {
        saveConfig({ apiKey: apiKey.trim() });
        console.log("API key saved to ~/.codepal/config.json");
      }
      resolve();
    });
  });
}

function doctor() {
  console.log("Codepal Doctor\n");

  // Check API key
  const apiKey = getApiKey();
  if (apiKey) {
    console.log("✓ API key configured");
  } else {
    console.log("✗ API key not configured");
    console.log("  Run 'codepal configure' or set ANTHROPIC_API_KEY");
  }

  // Check Bun version
  console.log(`✓ Bun ${Bun.version}`);

  // Check Node modules
  try {
    require("@anthropic-ai/sdk");
    console.log("✓ @anthropic-ai/sdk installed");
  } catch {
    console.log("✗ @anthropic-ai/sdk not installed");
  }

  try {
    require("ink");
    console.log("✓ ink installed");
  } catch {
    console.log("✗ ink not installed");
  }
}

function listTools() {
  console.log(`
Available Tools:

  Read      Read file contents
            Read(file_path="/path/to/file")

  Write     Create or replace files
            Write(file_path="/path/to/file", content="...")

  Edit      Edit files using search/replace
            Edit(file_path="...", old_string="...", new_string="...")

  Glob      Find files by pattern
            Glob(pattern="**/*.ts")

  Grep      Search file contents
            Grep(pattern="TODO", path="src/")

  Bash      Execute shell commands
            Bash(command="ls -la")
`);
}

async function main() {
  const { options, positional } = parseArgs();

  // Handle help and version
  if (options.help) {
    printHelp();
    return;
  }

  if (options.version) {
    printVersion();
    return;
  }

  // Handle subcommands
  if (options.configure) {
    await configure();
    return;
  }

  if (options.doctor) {
    doctor();
    return;
  }

  if (options.tools) {
    listTools();
    return;
  }

  // Check for API key
  const apiKey = getApiKey();
  if (!apiKey) {
    console.log("API key not configured.");
    console.log("Run 'codepal configure' or set ANTHROPIC_API_KEY environment variable.");
    process.exit(1);
  }

  // Build settings
  const settings = getSettings({
    model: options.model ? resolveModel(options.model as string) : undefined,
    enableThinking: options.thinking as boolean | undefined,
    thinkingBudget: options.thinkingBudget
      ? Number(options.thinkingBudget)
      : undefined,
    maxCost: options.maxCost ? Number(options.maxCost) : undefined,
    maxIterations: options.maxTurns ? Number(options.maxTurns) : undefined,
    dryRun: options.dryRun as boolean | undefined,
  });

  const theme = getTheme((options.theme as string) ?? settings.theme);

  // Get initial prompt from args or stdin
  let initialPrompt = positional.join(" ");

  // Check for piped stdin
  if (!initialPrompt && !process.stdin.isTTY) {
    const chunks: Buffer[] = [];
    for await (const chunk of process.stdin) {
      chunks.push(chunk);
    }
    initialPrompt = Buffer.concat(chunks).toString("utf-8").trim();
    if (initialPrompt && !options.print) {
      options.print = true; // Force print mode for piped input
    }
  }

  // Handle session resume
  let initialContext: ConversationContext | undefined;
  let resumedSessionName: string | undefined;

  if (options.continue || options.resume) {
    const sessionId = options.resume as string || getLatestSessionId();
    if (sessionId) {
      try {
        const { context, metadata } = loadSession(sessionId);
        initialContext = context;
        resumedSessionName = metadata.name;
      } catch (err) {
        console.error(`Failed to load session: ${err}`);
        process.exit(1);
      }
    } else if (options.continue) {
      console.log("No recent session to continue");
      process.exit(1);
    }
  }

  // Render the app
  render(
    <App
      settings={settings}
      theme={theme}
      initialPrompt={initialPrompt || undefined}
      printMode={options.print as boolean}
      initialContext={initialContext}
      resumedSessionName={resumedSessionName}
    />
  );
}

main().catch((err) => {
  console.error("Error:", err);
  process.exit(1);
});
