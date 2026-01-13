/**
 * Agent loader - loads agent definitions from markdown files with frontmatter.
 */

import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Agent definition loaded from a markdown file.
 */
export interface AgentDefinition {
  name: string;
  description: string;
  systemPrompt: string;
  allowedTools?: string[];
  defaultModel?: string;
  maxIterations?: number;
  color?: string;
}

/**
 * Parsed frontmatter from a markdown file.
 */
interface Frontmatter {
  name?: string;
  description?: string;
  tools?: string;
  model?: string;
  maxIterations?: number;
  color?: string;
}

/**
 * Parse YAML-like frontmatter from markdown content.
 * Simple key: value parsing without external dependencies.
 */
export function parseFrontmatter(content: string): { frontmatter: Frontmatter; body: string } {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);

  if (!match) {
    return { frontmatter: {}, body: content };
  }

  const [, frontmatterStr, body] = match;
  const frontmatter: Frontmatter = {};

  // Parse simple key: value pairs
  for (const line of frontmatterStr!.split("\n")) {
    const colonIndex = line.indexOf(":");
    if (colonIndex === -1) continue;

    const key = line.slice(0, colonIndex).trim();
    let value = line.slice(colonIndex + 1).trim();

    // Remove surrounding quotes if present
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }

    if (key === "maxIterations") {
      frontmatter[key] = parseInt(value, 10);
    } else if (key in { name: 1, description: 1, tools: 1, model: 1, color: 1 }) {
      (frontmatter as Record<string, string>)[key] = value;
    }
  }

  return { frontmatter, body: body!.trim() };
}

/**
 * Load a single agent from a markdown file.
 */
export function loadAgent(filePath: string): AgentDefinition | null {
  if (!existsSync(filePath)) {
    return null;
  }

  const content = readFileSync(filePath, "utf-8");
  const { frontmatter, body } = parseFrontmatter(content);

  if (!frontmatter.name) {
    return null;
  }

  const agent: AgentDefinition = {
    name: frontmatter.name,
    description: frontmatter.description || "",
    systemPrompt: body,
  };

  if (frontmatter.tools) {
    agent.allowedTools = frontmatter.tools.split(",").map((t) => t.trim());
  }

  if (frontmatter.model) {
    agent.defaultModel = frontmatter.model;
  }

  if (frontmatter.maxIterations) {
    agent.maxIterations = frontmatter.maxIterations;
  }

  if (frontmatter.color) {
    agent.color = frontmatter.color;
  }

  return agent;
}

/**
 * Load all agents from a directory.
 */
export function loadAgentsFromDir(dir: string): Map<string, AgentDefinition> {
  const agents = new Map<string, AgentDefinition>();

  if (!existsSync(dir)) {
    return agents;
  }

  const files = readdirSync(dir).filter((f) => f.endsWith(".md"));

  for (const file of files) {
    const agent = loadAgent(join(dir, file));
    if (agent) {
      agents.set(agent.name, agent);
    }
  }

  return agents;
}

// Cache for built-in agents
let builtInAgentsCache: Map<string, AgentDefinition> | null = null;

/**
 * Get the directory containing built-in agent definitions.
 */
function getBuiltInAgentsDir(): string {
  // Handle both ESM and CommonJS contexts
  const currentFile = fileURLToPath(import.meta.url);
  return dirname(currentFile);
}

/**
 * Load built-in agents from the src/agents directory.
 * Results are cached after first load.
 */
export function getBuiltInAgents(): Map<string, AgentDefinition> {
  if (builtInAgentsCache) {
    return builtInAgentsCache;
  }

  builtInAgentsCache = loadAgentsFromDir(getBuiltInAgentsDir());
  return builtInAgentsCache;
}

/**
 * Get a specific agent by name.
 */
export function getAgent(name: string): AgentDefinition | undefined {
  return getBuiltInAgents().get(name);
}

/**
 * Get all available agent names.
 */
export function getAgentNames(): string[] {
  return Array.from(getBuiltInAgents().keys());
}

/**
 * Clear the agent cache (useful for testing or reloading).
 */
export function clearAgentCache(): void {
  builtInAgentsCache = null;
}
