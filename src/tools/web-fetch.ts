/**
 * WebFetch tool - fetches URL content and processes with AI.
 */

import Anthropic from "@anthropic-ai/sdk";
import TurndownService from "turndown";
import { Tool, type ToolResult, type JSONSchema } from "./base.ts";
import { getSettings, resolveModel } from "../config/settings.ts";

// === CACHE IMPLEMENTATION ===

interface CacheEntry {
  content: string;
  timestamp: number;
}

const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const CACHE_CLEANUP_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

const urlCache = new Map<string, CacheEntry>();

let cleanupInterval: ReturnType<typeof setInterval> | null = null;

function startCacheCleanup(): void {
  if (cleanupInterval) return;
  cleanupInterval = setInterval(() => {
    const now = Date.now();
    for (const [url, entry] of urlCache) {
      if (now - entry.timestamp > CACHE_TTL_MS) {
        urlCache.delete(url);
      }
    }
  }, CACHE_CLEANUP_INTERVAL_MS);
}

function getCachedContent(url: string): string | null {
  const entry = urlCache.get(url);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
    urlCache.delete(url);
    return null;
  }
  return entry.content;
}

function setCachedContent(url: string, content: string): void {
  urlCache.set(url, { content, timestamp: Date.now() });
  startCacheCleanup();
}

// === URL VALIDATION ===

function validateAndNormalizeUrl(urlString: string): URL {
  let normalized = urlString;
  if (normalized.startsWith("http://")) {
    normalized = "https://" + normalized.slice(7);
  }

  const url = new URL(normalized);

  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error(`Unsupported protocol: ${url.protocol}`);
  }

  return url;
}

// === TOOL CLASS ===

export class WebFetchTool extends Tool {
  readonly name = "WebFetch";

  readonly description = `Fetch content from a URL and process it with AI.

- Fetches URL content and converts HTML to markdown
- Processes the content using a prompt with a fast model
- Automatically upgrades HTTP to HTTPS
- Handles redirects (returns redirect info for cross-host redirects)
- Includes 15-minute self-cleaning cache

Usage:
- Provide a valid URL and a prompt describing what to extract
- The prompt guides how the AI processes the fetched content`;

  readonly inputSchema: JSONSchema = {
    type: "object",
    properties: {
      url: {
        type: "string",
        description: "The URL to fetch content from (HTTP auto-upgraded to HTTPS)",
      },
      prompt: {
        type: "string",
        description: "Instructions for processing the fetched content",
      },
    },
    required: ["url", "prompt"],
  };

  private turndown: TurndownService;

  constructor() {
    super();
    this.turndown = new TurndownService({
      headingStyle: "atx",
      codeBlockStyle: "fenced",
    });
    this.turndown.remove(["script", "style", "noscript"]);
  }

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    const urlInput = input.url as string;
    const prompt = input.prompt as string;

    if (!urlInput || typeof urlInput !== "string") {
      return this.error("URL is required");
    }
    if (!prompt || typeof prompt !== "string") {
      return this.error("Prompt is required");
    }

    let url: URL;
    try {
      url = validateAndNormalizeUrl(urlInput);
    } catch (err) {
      return this.error(`Invalid URL: ${err instanceof Error ? err.message : err}`);
    }

    const normalizedUrl = url.toString();

    // Check cache first
    const cachedContent = getCachedContent(normalizedUrl);
    if (cachedContent) {
      return this.processContent(cachedContent, prompt, { cached: true, url: normalizedUrl });
    }

    // Fetch URL content
    let markdownContent: string;
    try {
      const fetchResult = await this.fetchUrl(url);

      // Handle redirect to different host
      if (fetchResult.redirected && fetchResult.redirectUrl) {
        const originalHost = url.hostname;
        const redirectUrl = new URL(fetchResult.redirectUrl);
        if (redirectUrl.hostname !== originalHost) {
          return this.success(
            `The URL redirected to a different host: ${fetchResult.redirectUrl}\n\n` +
              `Please make a new WebFetch request with this URL to fetch the content.`,
            { redirectUrl: fetchResult.redirectUrl, originalUrl: normalizedUrl }
          );
        }
      }

      markdownContent = fetchResult.content;
    } catch (err) {
      return this.error(`Fetching URL: ${err instanceof Error ? err.message : err}`);
    }

    // Cache the content
    setCachedContent(normalizedUrl, markdownContent);

    // Process with AI
    return this.processContent(markdownContent, prompt, { cached: false, url: normalizedUrl });
  }

  private async fetchUrl(url: URL): Promise<{
    content: string;
    redirected: boolean;
    redirectUrl?: string;
  }> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    try {
      const response = await fetch(url.toString(), {
        signal: controller.signal,
        headers: {
          "User-Agent": "Codepal/0.1 (AI Assistant)",
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
        redirect: "follow",
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const contentType = response.headers.get("content-type") || "";
      const html = await response.text();

      // Convert to markdown if HTML
      let content: string;
      if (contentType.includes("text/html") || contentType.includes("application/xhtml")) {
        content = this.turndown.turndown(html);
      } else if (contentType.includes("text/plain") || contentType.includes("application/json")) {
        content = html;
      } else {
        content = this.turndown.turndown(html);
      }

      // Truncate very large content
      const maxLength = 100000;
      if (content.length > maxLength) {
        content = content.slice(0, maxLength) + "\n\n... (content truncated)";
      }

      return {
        content,
        redirected: response.redirected,
        redirectUrl: response.redirected ? response.url : undefined,
      };
    } finally {
      clearTimeout(timeoutId);
    }
  }

  private async processContent(
    content: string,
    prompt: string,
    metadata: Record<string, unknown>
  ): Promise<ToolResult> {
    try {
      const settings = getSettings();
      const client = new Anthropic({ apiKey: settings.anthropicApiKey });
      const model = resolveModel("haiku");

      const response = await client.messages.create({
        model,
        max_tokens: 4096,
        messages: [
          {
            role: "user",
            content: `Here is the content fetched from a web page:\n\n<content>\n${content}\n</content>\n\n${prompt}`,
          },
        ],
      });

      const textContent = response.content
        .filter((block): block is Anthropic.TextBlock => block.type === "text")
        .map((block) => block.text)
        .join("\n");

      return this.success(textContent, {
        ...metadata,
        contentLength: content.length,
        model,
      });
    } catch (err) {
      return this.error(`Processing content: ${err instanceof Error ? err.message : err}`);
    }
  }
}

// Export cache utilities for testing
export { urlCache, CACHE_TTL_MS, getCachedContent, setCachedContent };
