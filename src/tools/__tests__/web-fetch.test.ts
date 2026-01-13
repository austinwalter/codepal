/**
 * Tests for WebFetch tool.
 */

import { describe, test, expect, beforeEach, vi, afterEach } from "vitest";
import { WebFetchTool, urlCache, CACHE_TTL_MS, getCachedContent, setCachedContent } from "../web-fetch.ts";

describe("WebFetchTool", () => {
  const tool = new WebFetchTool();

  beforeEach(() => {
    urlCache.clear();
  });

  test("has correct name", () => {
    expect(tool.name).toBe("WebFetch");
  });

  test("has correct API format", () => {
    const def = tool.toAPIFormat();
    expect(def.name).toBe("WebFetch");
    expect(def.input_schema.required).toContain("url");
    expect(def.input_schema.required).toContain("prompt");
  });

  test("input schema has all parameters", () => {
    const schema = tool.inputSchema;
    expect(schema.properties).toHaveProperty("url");
    expect(schema.properties).toHaveProperty("prompt");
  });

  test("returns error for missing URL", async () => {
    const result = await tool.execute({ prompt: "test" });
    expect(result.isError).toBe(true);
    expect(result.content).toContain("URL is required");
  });

  test("returns error for missing prompt", async () => {
    const result = await tool.execute({ url: "https://example.com" });
    expect(result.isError).toBe(true);
    expect(result.content).toContain("Prompt is required");
  });

  test("returns error for invalid URL", async () => {
    const result = await tool.execute({ url: "not-a-url", prompt: "test" });
    expect(result.isError).toBe(true);
    expect(result.content).toContain("Invalid URL");
  });

  test("returns error for unsupported protocol", async () => {
    const result = await tool.execute({ url: "ftp://example.com/file", prompt: "test" });
    expect(result.isError).toBe(true);
    expect(result.content).toContain("Unsupported protocol");
  });
});

describe("WebFetch Cache", () => {
  beforeEach(() => {
    urlCache.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("setCachedContent stores content", () => {
    setCachedContent("https://example.com", "test content");
    expect(getCachedContent("https://example.com")).toBe("test content");
  });

  test("getCachedContent returns null for non-existent URL", () => {
    expect(getCachedContent("https://not-cached.com")).toBeNull();
  });

  test("cache expires after TTL", () => {
    const originalDateNow = Date.now;

    // Set content
    setCachedContent("https://example.com", "test content");
    expect(getCachedContent("https://example.com")).toBe("test content");

    // Mock time passing beyond TTL
    vi.spyOn(Date, "now").mockImplementation(() => originalDateNow() + CACHE_TTL_MS + 1000);

    expect(getCachedContent("https://example.com")).toBeNull();
  });

  test("cache entry is deleted when expired", () => {
    const originalDateNow = Date.now;

    setCachedContent("https://example.com", "test content");
    expect(urlCache.has("https://example.com")).toBe(true);

    // Mock time passing beyond TTL
    vi.spyOn(Date, "now").mockImplementation(() => originalDateNow() + CACHE_TTL_MS + 1000);

    // Access triggers deletion
    getCachedContent("https://example.com");
    expect(urlCache.has("https://example.com")).toBe(false);
  });
});

describe("URL Normalization", () => {
  const tool = new WebFetchTool();

  beforeEach(() => {
    urlCache.clear();
  });

  // Note: These tests will fail on network but validate URL was processed
  test("accepts HTTPS URL", async () => {
    const result = await tool.execute({
      url: "https://definitely-not-real-domain-xyz.com",
      prompt: "test",
    });
    // Will fail on network, but error should not be about URL validation
    expect(result.isError).toBe(true);
    expect(result.content).not.toContain("Invalid URL");
  });

  test("accepts HTTP URL (will be upgraded)", async () => {
    const result = await tool.execute({
      url: "http://definitely-not-real-domain-xyz.com",
      prompt: "test",
    });
    // Will fail on network, but error should not be about URL validation
    expect(result.isError).toBe(true);
    expect(result.content).not.toContain("Invalid URL");
  });
});
