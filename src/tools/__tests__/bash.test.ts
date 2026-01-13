/**
 * Tests for Bash tool.
 */

import { describe, test, expect } from "vitest";
import { BashTool } from "../bash.ts";

describe("BashTool", () => {
  test("simple command", async () => {
    const tool = new BashTool();
    const result = await tool.execute({ command: "echo 'hello world'" });

    expect(result.isError).toBe(false);
    expect(result.content).toContain("hello world");
  });

  test("command with exit code", async () => {
    const tool = new BashTool();
    const result = await tool.execute({ command: "exit 1" });

    expect(result.isError).toBe(true);
    expect(result.content).toContain("Exit code 1");
  });

  test("command timeout", async () => {
    const tool = new BashTool({ timeoutMs: 100 }); // 100ms timeout
    const result = await tool.execute({
      command: "sleep 10",
      timeout: 100,
    });

    expect(result.isError).toBe(true);
    expect((result.content as string).toLowerCase()).toContain("timed out");
  });

  test("command with stderr", async () => {
    const tool = new BashTool();
    const result = await tool.execute({ command: "echo 'error' >&2" });

    // Not an error if exit code is 0
    expect(result.isError).toBe(false);
    expect(result.content).toContain("error");
  });

  test("command with both stdout and stderr", async () => {
    const tool = new BashTool();
    const result = await tool.execute({
      command: "echo 'stdout message' && echo 'stderr message' >&2",
    });

    expect(result.isError).toBe(false);
    expect(result.content).toContain("stdout message");
    expect(result.content).toContain("stderr message");
  });

  test("empty output command", async () => {
    const tool = new BashTool();
    const result = await tool.execute({ command: "true" });

    expect(result.isError).toBe(false);
    expect(result.content).toBe("(no output)");
  });
});
