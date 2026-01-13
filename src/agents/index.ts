/**
 * Agents module - exports agent loader and types.
 */

export {
  type AgentDefinition,
  parseFrontmatter,
  loadAgent,
  loadAgentsFromDir,
  getBuiltInAgents,
  getAgent,
  getAgentNames,
  clearAgentCache,
} from "./loader.ts";
