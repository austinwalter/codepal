/**
 * TodoWrite tool - manages task lists for tracking progress.
 */

import { Tool, type ToolResult, type JSONSchema } from "./base.ts";

/**
 * Todo item states.
 */
export type TodoStatus = "pending" | "in_progress" | "completed";

/**
 * A single todo item.
 */
export interface TodoItem {
  /** The task description (imperative form, e.g., "Run tests") */
  content: string;
  /** Current status */
  status: TodoStatus;
  /** Active form shown during execution (e.g., "Running tests") */
  activeForm: string;
}

/**
 * Global todo state - shared across all tool invocations.
 */
class TodoState {
  private static instance: TodoState;
  private todos: TodoItem[] = [];
  private listeners: Set<(todos: TodoItem[]) => void> = new Set();

  private constructor() {}

  static getInstance(): TodoState {
    if (!TodoState.instance) {
      TodoState.instance = new TodoState();
    }
    return TodoState.instance;
  }

  getTodos(): TodoItem[] {
    return [...this.todos];
  }

  setTodos(todos: TodoItem[]): void {
    this.todos = todos;
    this.notifyListeners();
  }

  subscribe(listener: (todos: TodoItem[]) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notifyListeners(): void {
    for (const listener of this.listeners) {
      listener(this.todos);
    }
  }

  clear(): void {
    this.todos = [];
    this.notifyListeners();
  }
}

/** Export singleton for use in UI components */
export const todoState = TodoState.getInstance();

/**
 * Format todos for display.
 */
function formatTodos(todos: TodoItem[]): string {
  if (todos.length === 0) {
    return "Todo list is empty.";
  }

  const statusSymbols: Record<TodoStatus, string> = {
    pending: "[ ]",
    in_progress: "[~]",
    completed: "[x]",
  };

  const lines = todos.map((todo, i) => {
    const symbol = statusSymbols[todo.status];
    const status = todo.status === "in_progress" ? ` (${todo.activeForm})` : "";
    return `${i + 1}. ${symbol} ${todo.content}${status}`;
  });

  const completed = todos.filter((t) => t.status === "completed").length;
  const total = todos.length;

  lines.push("");
  lines.push(`Progress: ${completed}/${total} completed`);

  return lines.join("\n");
}

export class TodoWriteTool extends Tool {
  readonly name = "TodoWrite";

  readonly description = `Manage a task list to track progress on complex tasks.

Use this tool to:
- Create a todo list when starting multi-step work
- Mark tasks as in_progress when starting them
- Mark tasks as completed when done
- Add new tasks discovered during work

Task states:
- pending: Task not yet started
- in_progress: Currently working on (limit to ONE at a time)
- completed: Task finished

Each task has:
- content: Imperative description (e.g., "Run tests")
- activeForm: Present continuous form (e.g., "Running tests")
- status: Current state

Best practices:
- Keep exactly ONE task in_progress at any time
- Mark tasks completed immediately after finishing
- Break complex tasks into smaller steps`;

  readonly inputSchema: JSONSchema = {
    type: "object",
    properties: {
      todos: {
        type: "array",
        description: "The complete updated todo list",
        items: {
          type: "object",
          properties: {
            content: {
              type: "string",
              description: "Task description in imperative form (e.g., 'Fix the bug')",
            },
            status: {
              type: "string",
              enum: ["pending", "in_progress", "completed"],
              description: "Current status of the task",
            },
            activeForm: {
              type: "string",
              description: "Present continuous form (e.g., 'Fixing the bug')",
            },
          },
          required: ["content", "status", "activeForm"],
        },
      },
    },
    required: ["todos"],
  };

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    const todosInput = input.todos as Array<{
      content: string;
      status: string;
      activeForm: string;
    }>;

    if (!Array.isArray(todosInput)) {
      return this.error("todos must be an array");
    }

    // Validate each todo
    const todos: TodoItem[] = [];
    for (let i = 0; i < todosInput.length; i++) {
      const todo = todosInput[i];

      if (!todo) {
        return this.error(`Todo ${i + 1}: invalid todo item`);
      }

      if (!todo.content || typeof todo.content !== "string") {
        return this.error(`Todo ${i + 1}: content is required and must be a string`);
      }

      if (!todo.activeForm || typeof todo.activeForm !== "string") {
        return this.error(`Todo ${i + 1}: activeForm is required and must be a string`);
      }

      if (!["pending", "in_progress", "completed"].includes(todo.status)) {
        return this.error(
          `Todo ${i + 1}: status must be 'pending', 'in_progress', or 'completed'`
        );
      }

      todos.push({
        content: todo.content,
        status: todo.status as TodoStatus,
        activeForm: todo.activeForm,
      });
    }

    // Update global state
    todoState.setTodos(todos);

    // Return formatted output
    const output = formatTodos(todos);

    return this.success(output, {
      todoCount: todos.length,
      completed: todos.filter((t) => t.status === "completed").length,
      inProgress: todos.filter((t) => t.status === "in_progress").length,
      pending: todos.filter((t) => t.status === "pending").length,
    });
  }
}
