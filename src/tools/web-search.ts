/**
 * WebSearch tool - search the web for information.
 * Currently uses a mock provider. Structured for easy real provider integration.
 */

import { Tool, type ToolResult, type JSONSchema } from "./base.ts";

// === INTERFACES ===

export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

export interface SearchProvider {
  search(query: string): Promise<SearchResult[]>;
}

// === MOCK PROVIDER ===

/**
 * Mock search provider for development/testing.
 * Replace with real provider (Brave, SerpAPI, Tavily, etc.) later.
 */
export class MockSearchProvider implements SearchProvider {
  async search(query: string): Promise<SearchResult[]> {
    // Generate mock results based on query
    const words = query.toLowerCase().split(/\s+/).slice(0, 3);
    const baseWord = words[0] || "search";

    return [
      {
        title: `${this.capitalize(baseWord)} - Wikipedia`,
        url: `https://en.wikipedia.org/wiki/${encodeURIComponent(baseWord)}`,
        snippet: `${this.capitalize(baseWord)} is a topic related to "${query}". This article provides comprehensive information...`,
      },
      {
        title: `Understanding ${query} - Developer Guide`,
        url: `https://docs.example.com/${encodeURIComponent(baseWord)}/guide`,
        snippet: `Learn about ${query} with our comprehensive developer guide. Includes examples, best practices, and more.`,
      },
      {
        title: `${query} Tutorial for Beginners`,
        url: `https://tutorial.example.com/${encodeURIComponent(baseWord)}`,
        snippet: `A beginner-friendly tutorial covering ${query}. Step-by-step instructions to get started quickly.`,
      },
      {
        title: `${this.capitalize(baseWord)} Documentation`,
        url: `https://example.com/docs/${encodeURIComponent(baseWord)}`,
        snippet: `Official documentation for ${baseWord}. API reference, configuration options, and usage examples.`,
      },
    ];
  }

  private capitalize(s: string): string {
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
}

// === TOOL CLASS ===

export class WebSearchTool extends Tool {
  readonly name = "WebSearch";

  readonly description = `Search the web for information.

- Returns search results with titles, URLs, and snippets
- Filter results by allowed or blocked domains
- Use for finding up-to-date information

Note: Currently using mock results. Real search provider to be integrated.`;

  readonly inputSchema: JSONSchema = {
    type: "object",
    properties: {
      query: {
        type: "string",
        description: "The search query",
      },
      allowed_domains: {
        type: "array",
        items: { type: "string" },
        description: "Only include results from these domains (whitelist)",
      },
      blocked_domains: {
        type: "array",
        items: { type: "string" },
        description: "Exclude results from these domains (blacklist)",
      },
    },
    required: ["query"],
  };

  private provider: SearchProvider;

  constructor(provider?: SearchProvider) {
    super();
    this.provider = provider ?? new MockSearchProvider();
  }

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    const query = input.query as string;
    const allowedDomains = input.allowed_domains as string[] | undefined;
    const blockedDomains = input.blocked_domains as string[] | undefined;

    if (!query || typeof query !== "string" || query.trim() === "") {
      return this.error("Query is required");
    }

    try {
      let results = await this.provider.search(query.trim());

      // Filter by allowed domains
      if (allowedDomains && allowedDomains.length > 0) {
        results = results.filter((r) => {
          const url = new URL(r.url);
          return allowedDomains.some((domain) => url.hostname.includes(domain));
        });
      }

      // Filter out blocked domains
      if (blockedDomains && blockedDomains.length > 0) {
        results = results.filter((r) => {
          const url = new URL(r.url);
          return !blockedDomains.some((domain) => url.hostname.includes(domain));
        });
      }

      if (results.length === 0) {
        return this.success(`No results found for "${query}"`, { resultCount: 0 });
      }

      // Format results as markdown
      const formatted = results
        .map((r, i) => `${i + 1}. **${r.title}**\n   ${r.url}\n   ${r.snippet}`)
        .join("\n\n");

      return this.success(`Found ${results.length} results for "${query}":\n\n${formatted}`, {
        resultCount: results.length,
        query,
      });
    } catch (err) {
      return this.error(`Search failed: ${err instanceof Error ? err.message : err}`);
    }
  }
}
