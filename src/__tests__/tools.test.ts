/**
 * Tests for tool implementations.
 */

import { describe, test, expect, beforeEach, afterEach } from "vitest";
import { mkdirSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

// Import tools
import { ReadTool } from "../tools/read.ts";
import { WriteTool } from "../tools/write.ts";
import { EditTool } from "../tools/edit.ts";
import { GlobTool } from "../tools/glob.ts";
import { GrepTool } from "../tools/grep.ts";
import { BashTool } from "../tools/bash.ts";

const TEST_DIR = join(tmpdir(), "codepal-test-" + Date.now());

beforeEach(() => {
  mkdirSync(TEST_DIR, { recursive: true });
});

afterEach(() => {
  rmSync(TEST_DIR, { recursive: true, force: true });
});

describe("ReadTool", () => {
  const tool = new ReadTool();

  test("reads file contents with line numbers", async () => {
    const filePath = join(TEST_DIR, "test.txt");
    writeFileSync(filePath, "line 1\nline 2\nline 3");

    const result = await tool.execute({ file_path: filePath });

    expect(result.isError).toBe(false);
    expect(result.content).toContain("1\tline 1");
    expect(result.content).toContain("2\tline 2");
    expect(result.content).toContain("3\tline 3");
  });

  test("returns error for non-existent file", async () => {
    const result = await tool.execute({ file_path: join(TEST_DIR, "nonexistent.txt") });

    expect(result.isError).toBe(true);
    expect(result.content).toContain("Error");
  });

  test("supports offset and limit", async () => {
    const filePath = join(TEST_DIR, "test.txt");
    writeFileSync(filePath, "line 1\nline 2\nline 3\nline 4\nline 5");

    const result = await tool.execute({ file_path: filePath, offset: 2, limit: 2 });

    expect(result.isError).toBe(false);
    expect(result.content).toContain("line 2");
    expect(result.content).toContain("line 3");
    expect(result.content).not.toContain("line 1");
    expect(result.content).not.toContain("line 4");
  });

  test("has correct definition", () => {
    const def = tool.toAPIFormat();
    expect(def.name).toBe("Read");
    expect(def.input_schema.required).toContain("file_path");
  });
});

describe("WriteTool", () => {
  const tool = new WriteTool();

  test("creates new file", async () => {
    const filePath = join(TEST_DIR, "new-file.txt");
    const content = "Hello, World!";

    const result = await tool.execute({ file_path: filePath, content });

    expect(result.isError).toBe(false);
    expect(existsSync(filePath)).toBe(true);
  });

  test("creates nested directories", async () => {
    const filePath = join(TEST_DIR, "nested", "deep", "file.txt");
    const content = "nested content";

    const result = await tool.execute({ file_path: filePath, content });

    expect(result.isError).toBe(false);
    expect(existsSync(filePath)).toBe(true);
  });

  test("overwrites existing file", async () => {
    const filePath = join(TEST_DIR, "existing.txt");
    writeFileSync(filePath, "old content");

    const result = await tool.execute({ file_path: filePath, content: "new content" });

    expect(result.isError).toBe(false);
    const { readFileSync } = await import("node:fs");
    expect(readFileSync(filePath, "utf-8")).toBe("new content");
  });
});

describe("EditTool", () => {
  const tool = new EditTool();

  test("replaces string in file", async () => {
    const filePath = join(TEST_DIR, "edit.txt");
    writeFileSync(filePath, "Hello, World!");

    const result = await tool.execute({
      file_path: filePath,
      old_string: "World",
      new_string: "Universe",
    });

    expect(result.isError).toBe(false);
    const { readFileSync } = await import("node:fs");
    expect(readFileSync(filePath, "utf-8")).toBe("Hello, Universe!");
  });

  test("returns error if old_string not found", async () => {
    const filePath = join(TEST_DIR, "edit.txt");
    writeFileSync(filePath, "Hello, World!");

    const result = await tool.execute({
      file_path: filePath,
      old_string: "NotFound",
      new_string: "Replacement",
    });

    expect(result.isError).toBe(true);
  });

  test("returns diff in metadata", async () => {
    const filePath = join(TEST_DIR, "edit.txt");
    writeFileSync(filePath, "Hello, World!");

    const result = await tool.execute({
      file_path: filePath,
      old_string: "World",
      new_string: "Universe",
    });

    expect(result.metadata?.diff).toBeDefined();
  });
});

describe("GlobTool", () => {
  const tool = new GlobTool();

  test("finds files by pattern", async () => {
    writeFileSync(join(TEST_DIR, "file1.ts"), "");
    writeFileSync(join(TEST_DIR, "file2.ts"), "");
    writeFileSync(join(TEST_DIR, "file3.js"), "");

    const result = await tool.execute({ pattern: "*.ts", path: TEST_DIR });

    expect(result.isError).toBe(false);
    expect(result.content).toContain("file1.ts");
    expect(result.content).toContain("file2.ts");
    expect(result.content).not.toContain("file3.js");
  });

  test("finds files in nested directories", async () => {
    mkdirSync(join(TEST_DIR, "nested"), { recursive: true });
    writeFileSync(join(TEST_DIR, "nested", "deep.ts"), "");

    const result = await tool.execute({ pattern: "**/*.ts", path: TEST_DIR });

    expect(result.isError).toBe(false);
    expect(result.content).toContain("deep.ts");
  });

  test("returns all matching files", async () => {
    writeFileSync(join(TEST_DIR, "a.ts"), "");
    writeFileSync(join(TEST_DIR, "b.ts"), "");

    const result = await tool.execute({ pattern: "*.ts", path: TEST_DIR });

    expect(result.isError).toBe(false);
    expect(result.content).toContain("a.ts");
    expect(result.content).toContain("b.ts");
  });
});

describe("GrepTool", () => {
  const tool = new GrepTool();

  test("finds pattern in files", async () => {
    writeFileSync(join(TEST_DIR, "search.txt"), "Hello World\nGoodbye World");

    const result = await tool.execute({ pattern: "Hello", path: TEST_DIR });

    expect(result.isError).toBe(false);
    expect(result.content).toContain("Hello");
  });

  test("supports regex patterns", async () => {
    writeFileSync(join(TEST_DIR, "regex.txt"), "foo123bar\nfoo456bar");

    const result = await tool.execute({ pattern: "foo\\d+bar", path: TEST_DIR });

    expect(result.isError).toBe(false);
    expect(result.content).toContain("foo123bar");
  });

  test("supports case insensitive search", async () => {
    writeFileSync(join(TEST_DIR, "case.txt"), "HELLO world");

    const result = await tool.execute({
      pattern: "hello",
      path: TEST_DIR,
      case_insensitive: true,
    });

    expect(result.isError).toBe(false);
    expect(result.content).toContain("HELLO");
  });

  test("returns multiple matches", async () => {
    writeFileSync(join(TEST_DIR, "count.txt"), "match\nmatch\nmatch");

    const result = await tool.execute({ pattern: "match", path: TEST_DIR });

    expect(result.isError).toBe(false);
    expect(result.content).toContain("match");
    // Should find 3 matches
    expect(result.content).toContain("Found 3 matches");
  });
});

describe("BashTool", () => {
  const tool = new BashTool({ timeoutMs: 5000 });

  test("executes simple command", async () => {
    const result = await tool.execute({ command: "echo 'Hello'" });

    expect(result.isError).toBe(false);
    expect(result.content).toContain("Hello");
  });

  test("captures exit code", async () => {
    const result = await tool.execute({ command: "exit 0" });

    expect(result.isError).toBe(false);
    expect(result.metadata?.exitCode).toBe(0);
  });

  test("reports non-zero exit as error", async () => {
    const result = await tool.execute({ command: "exit 1" });

    expect(result.isError).toBe(true);
    expect(result.metadata?.exitCode).toBe(1);
  });

  test("handles command with arguments", async () => {
    const result = await tool.execute({ command: `ls -la ${TEST_DIR}` });

    expect(result.isError).toBe(false);
  });
});
