/**
 * Agent loader - loads agent definitions from markdown files with frontmatter.
 *
 * Load order (later sources override earlier):
 * 1. Built-in agents (src/agents/)
 * 2. Plugin agents (~/.codepal/plugins/[name]/agents/)
 * 3. User agents (~/.codepal/agents/)
 */

import { readFileSync, readdirSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { homedir } from "node:os";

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
  /** Source of this agent (built-in, plugin, user) */
  source?: "built-in" | "plugin" | "user";
  /** Plugin name if from a plugin */
  pluginName?: string;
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
 * Get the codepal config directory.
 */
export function getConfigDir(): string {
  return join(process.env.HOME ?? homedir(), ".codepal");
}

/**
 * Get the plugins directory.
 */
export function getPluginsDir(): string {
  return join(getConfigDir(), "plugins");
}

/**
 * Get the user agents directory.
 */
export function getUserAgentsDir(): string {
  return join(getConfigDir(), "agents");
}

/**
 * Ensure the config directories exist.
 */
export function ensureConfigDirs(): void {
  const dirs = [getConfigDir(), getPluginsDir(), getUserAgentsDir()];
  for (const dir of dirs) {
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
  }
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
export function loadAgentsFromDir(
  dir: string,
  source: AgentDefinition["source"] = "built-in",
  pluginName?: string
): Map<string, AgentDefinition> {
  const agents = new Map<string, AgentDefinition>();

  if (!existsSync(dir)) {
    return agents;
  }

  const files = readdirSync(dir).filter((f) => f.endsWith(".md"));

  for (const file of files) {
    const agent = loadAgent(join(dir, file));
    if (agent) {
      agent.source = source;
      if (pluginName) {
        agent.pluginName = pluginName;
      }
      agents.set(agent.name, agent);
    }
  }

  return agents;
}

/**
 * Get the bundled plugins directory (in source tree).
 */
function getBundledPluginsDir(): string {
  const currentFile = fileURLToPath(import.meta.url);
  return join(dirname(currentFile), "..", "plugins");
}

/**
 * Load agents from a plugins directory.
 */
function loadAgentsFromPluginsDir(pluginsDir: string): Map<string, AgentDefinition> {
  const agents = new Map<string, AgentDefinition>();

  if (!existsSync(pluginsDir)) {
    return agents;
  }

  // Scan for plugin directories
  const entries = readdirSync(pluginsDir, { withFileTypes: true });

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;

    const pluginName = entry.name;
    const agentsDir = join(pluginsDir, pluginName, "agents");

    if (existsSync(agentsDir)) {
      const pluginAgents = loadAgentsFromDir(agentsDir, "plugin", pluginName);
      for (const [name, agent] of pluginAgents) {
        agents.set(name, agent);
      }
    }
  }

  return agents;
}

/**
 * Load agents from all plugins (bundled + user-installed).
 */
export function loadPluginAgents(): Map<string, AgentDefinition> {
  const agents = new Map<string, AgentDefinition>();

  // 1. Load bundled plugins (src/plugins/)
  const bundled = loadAgentsFromPluginsDir(getBundledPluginsDir());
  for (const [name, agent] of bundled) {
    agents.set(name, agent);
  }

  // 2. Load user-installed plugins (~/.codepal/plugins/) - override bundled
  const userInstalled = loadAgentsFromPluginsDir(getPluginsDir());
  for (const [name, agent] of userInstalled) {
    agents.set(name, agent);
  }

  return agents;
}

// Cache for all agents
let agentsCache: Map<string, AgentDefinition> | null = null;

/**
 * Get the directory containing built-in agent definitions.
 */
function getBuiltInAgentsDir(): string {
  const currentFile = fileURLToPath(import.meta.url);
  return dirname(currentFile);
}

/**
 * Load all agents from all sources.
 * Order: built-in -> plugins -> user (later overrides earlier)
 */
export function getAllAgents(): Map<string, AgentDefinition> {
  if (agentsCache) {
    return agentsCache;
  }

  const agents = new Map<string, AgentDefinition>();

  // 1. Load built-in agents
  const builtIn = loadAgentsFromDir(getBuiltInAgentsDir(), "built-in");
  for (const [name, agent] of builtIn) {
    agents.set(name, agent);
  }

  // 2. Load plugin agents (override built-in)
  const plugins = loadPluginAgents();
  for (const [name, agent] of plugins) {
    agents.set(name, agent);
  }

  // 3. Load user agents (override everything)
  const userAgentsDir = getUserAgentsDir();
  if (existsSync(userAgentsDir)) {
    const user = loadAgentsFromDir(userAgentsDir, "user");
    for (const [name, agent] of user) {
      agents.set(name, agent);
    }
  }

  agentsCache = agents;
  return agents;
}

/**
 * Load built-in agents only (for backward compatibility).
 * @deprecated Use getAllAgents() instead
 */
export function getBuiltInAgents(): Map<string, AgentDefinition> {
  return getAllAgents();
}

/**
 * Get a specific agent by name.
 */
export function getAgent(name: string): AgentDefinition | undefined {
  return getAllAgents().get(name);
}

/**
 * Get all available agent names.
 */
export function getAgentNames(): string[] {
  return Array.from(getAllAgents().keys());
}

/**
 * Clear the agent cache (useful for testing or reloading).
 */
export function clearAgentCache(): void {
  agentsCache = null;
}
