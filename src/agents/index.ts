/**
 * Agents module - exports agent loader and types.
 */

export {
  type AgentDefinition,
  parseFrontmatter,
  loadAgent,
  loadAgentsFromDir,
  loadPluginAgents,
  getAllAgents,
  getBuiltInAgents,
  getAgent,
  getAgentNames,
  clearAgentCache,
  getConfigDir,
  getPluginsDir,
  getUserAgentsDir,
  ensureConfigDirs,
} from "./loader.ts";
