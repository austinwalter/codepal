/**
 * Tests for TaskTool.
 */

import { describe, test, expect } from "vitest";
import { TaskTool, SUB_AGENT_TYPES } from "../task.ts";

describe("TaskTool", () => {
  const tool = new TaskTool();

  test("has correct name", () => {
    expect(tool.name).toBe("Task");
  });

  test("has correct API format", () => {
    const def = tool.toAPIFormat();
    expect(def.name).toBe("Task");
    expect(def.input_schema.required).toContain("prompt");
    expect(def.input_schema.required).toContain("subagent_type");
  });

  test("input schema has all parameters", () => {
    const schema = tool.inputSchema;
    expect(schema.properties).toHaveProperty("prompt");
    expect(schema.properties).toHaveProperty("subagent_type");
    expect(schema.properties).toHaveProperty("description");
    expect(schema.properties).toHaveProperty("model");
    expect(schema.properties).toHaveProperty("max_turns");
    expect(schema.properties).toHaveProperty("resume");
  });

  test("subagent_type has enum with valid options", () => {
    const schema = tool.inputSchema;
    const subagentSchema = schema.properties?.subagent_type;
    expect(subagentSchema?.enum).toContain("Explore");
    expect(subagentSchema?.enum).toContain("Bash");
    expect(subagentSchema?.enum).toContain("general-purpose");
    expect(subagentSchema?.enum).toContain("Plan");
  });

  test("model has enum with valid options", () => {
    const schema = tool.inputSchema;
    const modelSchema = schema.properties?.model;
    expect(modelSchema?.enum).toContain("sonnet");
    expect(modelSchema?.enum).toContain("opus");
    expect(modelSchema?.enum).toContain("haiku");
  });

  test("returns error for unknown agent type", async () => {
    const result = await tool.execute({
      prompt: "test",
      subagent_type: "unknown-type",
    });
    expect(result.isError).toBe(true);
    expect(result.content).toContain("Unknown agent type");
  });

  test("returns error for invalid resume ID", async () => {
    const result = await tool.execute({
      prompt: "test",
      subagent_type: "Explore",
      resume: "nonexistent-id",
    });
    expect(result.isError).toBe(true);
    expect(result.content).toContain("No agent found");
  });
});

describe("SUB_AGENT_TYPES", () => {
  test("has Explore agent type", () => {
    const explore = SUB_AGENT_TYPES.Explore;
    expect(explore).toBeDefined();
    expect(explore!.name).toBe("Explore");
    expect(explore!.allowedTools).toContain("Glob");
    expect(explore!.allowedTools).toContain("Grep");
    expect(explore!.allowedTools).toContain("Read");
  });

  test("has Bash agent type", () => {
    const bash = SUB_AGENT_TYPES.Bash;
    expect(bash).toBeDefined();
    expect(bash!.name).toBe("Bash");
    expect(bash!.allowedTools).toContain("Bash");
  });

  test("has general-purpose agent type", () => {
    const gp = SUB_AGENT_TYPES["general-purpose"];
    expect(gp).toBeDefined();
    expect(gp!.name).toBe("general-purpose");
  });

  test("has Plan agent type", () => {
    const plan = SUB_AGENT_TYPES.Plan;
    expect(plan).toBeDefined();
    expect(plan!.name).toBe("Plan");
    expect(plan!.defaultModel).toBe("sonnet");
  });

  test("all agent types have required properties", () => {
    for (const [key, agent] of Object.entries(SUB_AGENT_TYPES)) {
      expect(agent.name).toBe(key);
      expect(agent.description).toBeDefined();
      expect(agent.systemPrompt).toBeDefined();
      expect(agent.systemPrompt.length).toBeGreaterThan(100);
    }
  });
});
