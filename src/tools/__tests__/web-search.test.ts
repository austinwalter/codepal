/**
 * Tests for WebSearch tool.
 */

import { describe, test, expect } from "vitest";
import { WebSearchTool, MockSearchProvider, type SearchResult, type SearchProvider } from "../web-search.ts";

describe("WebSearchTool", () => {
  const tool = new WebSearchTool();

  test("has correct name", () => {
    expect(tool.name).toBe("WebSearch");
  });

  test("has correct API format", () => {
    const def = tool.toAPIFormat();
    expect(def.name).toBe("WebSearch");
    expect(def.input_schema.required).toContain("query");
  });

  test("input schema has all parameters", () => {
    const schema = tool.inputSchema;
    expect(schema.properties).toHaveProperty("query");
    expect(schema.properties).toHaveProperty("allowed_domains");
    expect(schema.properties).toHaveProperty("blocked_domains");
  });

  test("returns error for missing query", async () => {
    const result = await tool.execute({});
    expect(result.isError).toBe(true);
    expect(result.content).toContain("Query is required");
  });

  test("returns error for empty query", async () => {
    const result = await tool.execute({ query: "   " });
    expect(result.isError).toBe(true);
    expect(result.content).toContain("Query is required");
  });

  test("returns results for valid query", async () => {
    const result = await tool.execute({ query: "typescript tutorial" });
    expect(result.isError).toBe(false);
    expect(result.content).toContain("Found");
    expect(result.content).toContain("typescript tutorial");
    expect(result.metadata?.resultCount).toBeGreaterThan(0);
  });

  test("formats results as markdown", async () => {
    const result = await tool.execute({ query: "test query" });
    expect(result.isError).toBe(false);
    // Check markdown formatting
    expect(result.content).toMatch(/\d+\. \*\*/); // numbered list with bold
    expect(result.content).toContain("https://"); // URLs included
  });
});

describe("WebSearchTool Domain Filtering", () => {
  const tool = new WebSearchTool();

  test("filters by allowed_domains", async () => {
    const result = await tool.execute({
      query: "test",
      allowed_domains: ["wikipedia.org"],
    });
    expect(result.isError).toBe(false);
    expect(result.content).toContain("wikipedia");
    expect(result.content).not.toContain("example.com/docs");
  });

  test("filters out blocked_domains", async () => {
    const result = await tool.execute({
      query: "test",
      blocked_domains: ["wikipedia.org"],
    });
    expect(result.isError).toBe(false);
    expect(result.content).not.toContain("wikipedia");
  });

  test("returns no results when all filtered out", async () => {
    const result = await tool.execute({
      query: "test",
      allowed_domains: ["nonexistent-domain.xyz"],
    });
    expect(result.isError).toBe(false);
    expect(result.content).toContain("No results found");
    expect(result.metadata?.resultCount).toBe(0);
  });
});

describe("MockSearchProvider", () => {
  const provider = new MockSearchProvider();

  test("returns array of results", async () => {
    const results = await provider.search("test query");
    expect(Array.isArray(results)).toBe(true);
    expect(results.length).toBeGreaterThan(0);
  });

  test("results have required fields", async () => {
    const results = await provider.search("javascript");
    for (const result of results) {
      expect(result).toHaveProperty("title");
      expect(result).toHaveProperty("url");
      expect(result).toHaveProperty("snippet");
      expect(typeof result.title).toBe("string");
      expect(typeof result.url).toBe("string");
      expect(typeof result.snippet).toBe("string");
    }
  });

  test("results include query terms", async () => {
    const query = "react hooks";
    const results = await provider.search(query);
    const allText = results.map((r) => `${r.title} ${r.snippet}`).join(" ").toLowerCase();
    expect(allText).toContain("react");
  });
});

describe("Custom SearchProvider", () => {
  test("tool accepts custom provider", async () => {
    const customProvider: SearchProvider = {
      async search(query: string): Promise<SearchResult[]> {
        return [
          {
            title: `Custom: ${query}`,
            url: "https://custom.example.com/result",
            snippet: "This is a custom search result",
          },
        ];
      },
    };

    const tool = new WebSearchTool(customProvider);
    const result = await tool.execute({ query: "my query" });

    expect(result.isError).toBe(false);
    expect(result.content).toContain("Custom: my query");
    expect(result.content).toContain("custom.example.com");
  });
});
