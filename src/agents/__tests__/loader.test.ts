/**
 * Tests for agent loader.
 */

import { describe, test, expect, beforeEach } from "vitest";
import {
  parseFrontmatter,
  getBuiltInAgents,
  getAgent,
  getAgentNames,
  clearAgentCache,
} from "../loader.ts";

describe("parseFrontmatter", () => {
  test("parses valid frontmatter", () => {
    const content = `---
name: test-agent
description: A test agent
tools: Glob, Grep, Read
model: haiku
maxIterations: 10
---

This is the system prompt.`;

    const { frontmatter, body } = parseFrontmatter(content);

    expect(frontmatter.name).toBe("test-agent");
    expect(frontmatter.description).toBe("A test agent");
    expect(frontmatter.tools).toBe("Glob, Grep, Read");
    expect(frontmatter.model).toBe("haiku");
    expect(frontmatter.maxIterations).toBe(10);
    expect(body).toBe("This is the system prompt.");
  });

  test("handles content without frontmatter", () => {
    const content = "Just some content without frontmatter";
    const { frontmatter, body } = parseFrontmatter(content);

    expect(frontmatter).toEqual({});
    expect(body).toBe(content);
  });

  test("handles quoted values", () => {
    const content = `---
name: "quoted-name"
description: 'single quoted'
---

Body`;

    const { frontmatter } = parseFrontmatter(content);

    expect(frontmatter.name).toBe("quoted-name");
    expect(frontmatter.description).toBe("single quoted");
  });

  test("handles multiline body", () => {
    const content = `---
name: test
---

Line 1
Line 2
Line 3`;

    const { body } = parseFrontmatter(content);

    expect(body).toBe("Line 1\nLine 2\nLine 3");
  });
});

describe("getBuiltInAgents", () => {
  beforeEach(() => {
    clearAgentCache();
  });

  test("loads agents from markdown files", () => {
    const agents = getBuiltInAgents();

    expect(agents.size).toBeGreaterThan(0);
  });

  test("includes expected built-in agents", () => {
    const agents = getBuiltInAgents();

    expect(agents.has("Explore")).toBe(true);
    expect(agents.has("Bash")).toBe(true);
    expect(agents.has("Plan")).toBe(true);
    expect(agents.has("code-reviewer")).toBe(true);
  });

  test("agents have required fields", () => {
    const agents = getBuiltInAgents();

    for (const [name, agent] of agents) {
      expect(agent.name).toBe(name);
      expect(agent.description).toBeTruthy();
      expect(agent.systemPrompt).toBeTruthy();
    }
  });

  test("caches results", () => {
    const agents1 = getBuiltInAgents();
    const agents2 = getBuiltInAgents();

    expect(agents1).toBe(agents2); // Same reference
  });
});

describe("getAgent", () => {
  beforeEach(() => {
    clearAgentCache();
  });

  test("returns agent by name", () => {
    const agent = getAgent("Explore");

    expect(agent).toBeDefined();
    expect(agent?.name).toBe("Explore");
  });

  test("returns undefined for unknown agent", () => {
    const agent = getAgent("nonexistent-agent");

    expect(agent).toBeUndefined();
  });
});

describe("getAgentNames", () => {
  beforeEach(() => {
    clearAgentCache();
  });

  test("returns array of agent names", () => {
    const names = getAgentNames();

    expect(Array.isArray(names)).toBe(true);
    expect(names.length).toBeGreaterThan(0);
    expect(names).toContain("Explore");
    expect(names).toContain("code-reviewer");
  });
});

describe("Agent content", () => {
  beforeEach(() => {
    clearAgentCache();
  });

  test("Explore agent has correct config", () => {
    const agent = getAgent("Explore");

    expect(agent?.defaultModel).toBe("haiku");
    expect(agent?.allowedTools).toContain("Glob");
    expect(agent?.allowedTools).toContain("Grep");
    expect(agent?.allowedTools).toContain("Read");
    expect(agent?.maxIterations).toBe(15);
  });

  test("code-reviewer agent has correct config", () => {
    const agent = getAgent("code-reviewer");

    expect(agent?.defaultModel).toBe("sonnet");
    expect(agent?.allowedTools).toContain("Bash");
    expect(agent?.systemPrompt).toContain("confidence");
  });

  test("code-simplifier uses opus model", () => {
    const agent = getAgent("code-simplifier");

    expect(agent?.defaultModel).toBe("opus");
  });
});
