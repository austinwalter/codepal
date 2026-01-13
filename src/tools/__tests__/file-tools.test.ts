/**
 * Tests for file tools (Read, Write, Edit).
 */

import { describe, test, expect, beforeEach, afterEach } from "vitest";
import { join } from "node:path";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { ReadTool } from "../read.ts";
import { WriteTool } from "../write.ts";
import { EditTool } from "../edit.ts";
import { createTempDir, createSampleFile } from "./fixtures.ts";

describe("ReadTool", () => {
  let tempDir: string;
  let cleanup: () => Promise<void>;
  let sampleFile: string;

  beforeEach(async () => {
    const temp = await createTempDir();
    tempDir = temp.path;
    cleanup = temp.cleanup;
    sampleFile = await createSampleFile(tempDir);
  });

  afterEach(async () => {
    await cleanup();
  });

  test("read existing file", async () => {
    const tool = new ReadTool();
    const result = await tool.execute({ file_path: sampleFile });

    expect(result.isError).toBe(false);
    expect(result.content).toContain("def hello():");
    // Check for line numbers (tab-separated)
    expect(result.content).toMatch(/\d+\t/);
  });

  test("read nonexistent file", async () => {
    const tool = new ReadTool();
    const result = await tool.execute({ file_path: "/nonexistent/file.txt" });

    expect(result.isError).toBe(true);
    expect((result.content as string).toLowerCase()).toContain("not found");
  });

  test("read with offset and limit", async () => {
    const tool = new ReadTool();
    const result = await tool.execute({
      file_path: sampleFile,
      offset: 2,
      limit: 2,
    });

    expect(result.isError).toBe(false);
    // Should start from line 2 (contains print)
    expect(result.content).toMatch(/^\s*2\t/);
  });
});

describe("WriteTool", () => {
  let tempDir: string;
  let cleanup: () => Promise<void>;

  beforeEach(async () => {
    const temp = await createTempDir();
    tempDir = temp.path;
    cleanup = temp.cleanup;
  });

  afterEach(async () => {
    await cleanup();
  });

  test("write new file", async () => {
    const tool = new WriteTool();
    const filePath = join(tempDir, "new_file.txt");
    const content = "Hello, World!";

    const result = await tool.execute({
      file_path: filePath,
      content,
    });

    expect(result.isError).toBe(false);

    // Verify file was created with correct content
    expect(existsSync(filePath)).toBe(true);
    expect(readFileSync(filePath, "utf-8")).toBe(content);
  });

  test("write creates directories", async () => {
    const tool = new WriteTool();
    const filePath = join(tempDir, "nested", "dir", "file.txt");
    const content = "Nested content";

    const result = await tool.execute({
      file_path: filePath,
      content,
    });

    expect(result.isError).toBe(false);

    // Verify file was created
    expect(existsSync(filePath)).toBe(true);
    expect(readFileSync(filePath, "utf-8")).toBe(content);
  });
});

describe("EditTool", () => {
  let tempDir: string;
  let cleanup: () => Promise<void>;
  let sampleFile: string;

  beforeEach(async () => {
    const temp = await createTempDir();
    tempDir = temp.path;
    cleanup = temp.cleanup;
    sampleFile = await createSampleFile(tempDir);
  });

  afterEach(async () => {
    await cleanup();
  });

  test("edit file", async () => {
    const tool = new EditTool();

    const result = await tool.execute({
      file_path: sampleFile,
      old_string: 'print("Hello, World!")',
      new_string: 'print("Hi there!")',
    });

    expect(result.isError).toBe(false);

    // Verify content was changed
    const content = readFileSync(sampleFile, "utf-8");
    expect(content).toContain('print("Hi there!")');
    expect(content).not.toContain('print("Hello, World!")');
  });

  test("edit string not found", async () => {
    const tool = new EditTool();

    const result = await tool.execute({
      file_path: sampleFile,
      old_string: "nonexistent string",
      new_string: "replacement",
    });

    expect(result.isError).toBe(true);
    expect((result.content as string).toLowerCase()).toContain("not found");
  });

  test("edit nonexistent file", async () => {
    const tool = new EditTool();

    const result = await tool.execute({
      file_path: "/nonexistent/file.txt",
      old_string: "old",
      new_string: "new",
    });

    expect(result.isError).toBe(true);
    expect((result.content as string).toLowerCase()).toContain("not found");
  });

  test("edit with multiple matches fails", async () => {
    // First, create a file with duplicate content
    const duplicateFile = join(tempDir, "duplicate.txt");
    writeFileSync(duplicateFile, "hello\nhello\nhello");

    const tool = new EditTool();
    const result = await tool.execute({
      file_path: duplicateFile,
      old_string: "hello",
      new_string: "world",
    });

    expect(result.isError).toBe(true);
    expect(result.content).toContain("3 times");
  });
});
