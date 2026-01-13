/**
 * Tests for TodoWriteTool.
 */

import { describe, test, expect, beforeEach } from "vitest";
import { TodoWriteTool, todoState } from "../todo-write.ts";

describe("TodoWriteTool", () => {
  const tool = new TodoWriteTool();

  beforeEach(() => {
    // Clear todo state before each test
    todoState.clear();
  });

  test("has correct name", () => {
    expect(tool.name).toBe("TodoWrite");
  });

  test("has correct API format", () => {
    const def = tool.toAPIFormat();
    expect(def.name).toBe("TodoWrite");
    expect(def.input_schema.required).toContain("todos");
  });

  test("input schema has todos array", () => {
    const schema = tool.inputSchema;
    expect(schema.properties).toHaveProperty("todos");
    expect(schema.properties?.todos?.type).toBe("array");
  });

  test("creates todos successfully", async () => {
    const result = await tool.execute({
      todos: [
        { content: "Task 1", status: "pending", activeForm: "Doing task 1" },
        { content: "Task 2", status: "in_progress", activeForm: "Doing task 2" },
      ],
    });

    expect(result.isError).toBe(false);
    expect(result.content).toContain("Task 1");
    expect(result.content).toContain("Task 2");
    expect(result.metadata?.todoCount).toBe(2);
  });

  test("updates global state", async () => {
    await tool.execute({
      todos: [
        { content: "Test task", status: "pending", activeForm: "Testing" },
      ],
    });

    const todos = todoState.getTodos();
    expect(todos).toHaveLength(1);
    expect(todos[0]?.content).toBe("Test task");
  });

  test("returns error for invalid status", async () => {
    const result = await tool.execute({
      todos: [
        { content: "Task", status: "invalid", activeForm: "Doing" },
      ],
    });

    expect(result.isError).toBe(true);
    expect(result.content).toContain("status must be");
  });

  test("returns error for missing content", async () => {
    const result = await tool.execute({
      todos: [
        { status: "pending", activeForm: "Doing" },
      ],
    });

    expect(result.isError).toBe(true);
    expect(result.content).toContain("content is required");
  });

  test("returns error for missing activeForm", async () => {
    const result = await tool.execute({
      todos: [
        { content: "Task", status: "pending" },
      ],
    });

    expect(result.isError).toBe(true);
    expect(result.content).toContain("activeForm is required");
  });

  test("returns error when todos is not an array", async () => {
    const result = await tool.execute({
      todos: "not an array",
    });

    expect(result.isError).toBe(true);
    expect(result.content).toContain("todos must be an array");
  });

  test("shows progress count in output", async () => {
    const result = await tool.execute({
      todos: [
        { content: "Task 1", status: "completed", activeForm: "Task 1" },
        { content: "Task 2", status: "completed", activeForm: "Task 2" },
        { content: "Task 3", status: "pending", activeForm: "Task 3" },
      ],
    });

    expect(result.isError).toBe(false);
    expect(result.content).toContain("2/3 completed");
    expect(result.metadata?.completed).toBe(2);
    expect(result.metadata?.pending).toBe(1);
  });

  test("shows status symbols correctly", async () => {
    const result = await tool.execute({
      todos: [
        { content: "Pending", status: "pending", activeForm: "Pending" },
        { content: "In Progress", status: "in_progress", activeForm: "Working" },
        { content: "Completed", status: "completed", activeForm: "Done" },
      ],
    });

    expect(result.content).toContain("[ ]");  // pending
    expect(result.content).toContain("[~]");  // in_progress
    expect(result.content).toContain("[x]");  // completed
  });

  test("empty todo list returns appropriate message", async () => {
    const result = await tool.execute({
      todos: [],
    });

    expect(result.isError).toBe(false);
    expect(result.content).toContain("empty");
  });
});

describe("todoState", () => {
  beforeEach(() => {
    todoState.clear();
  });

  test("getTodos returns empty array initially", () => {
    expect(todoState.getTodos()).toEqual([]);
  });

  test("setTodos updates state", () => {
    todoState.setTodos([
      { content: "Test", status: "pending", activeForm: "Testing" },
    ]);
    expect(todoState.getTodos()).toHaveLength(1);
  });

  test("clear empties the state", () => {
    todoState.setTodos([
      { content: "Test", status: "pending", activeForm: "Testing" },
    ]);
    todoState.clear();
    expect(todoState.getTodos()).toEqual([]);
  });

  test("subscribe notifies on changes", () => {
    let notified = false;
    const unsubscribe = todoState.subscribe(() => {
      notified = true;
    });

    todoState.setTodos([
      { content: "Test", status: "pending", activeForm: "Testing" },
    ]);

    expect(notified).toBe(true);
    unsubscribe();
  });

  test("unsubscribe stops notifications", () => {
    let callCount = 0;
    const unsubscribe = todoState.subscribe(() => {
      callCount++;
    });

    todoState.setTodos([{ content: "1", status: "pending", activeForm: "1" }]);
    unsubscribe();
    todoState.setTodos([{ content: "2", status: "pending", activeForm: "2" }]);

    expect(callCount).toBe(1);
  });
});
