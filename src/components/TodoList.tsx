/**
 * Todo list display component.
 */

import React, { useState, useEffect } from "react";
import { Box, Text } from "ink";
import type { Theme } from "../config/themes.ts";
import { todoState, type TodoItem, type TodoStatus } from "../tools/todo-write.ts";

interface TodoListProps {
  theme: Theme;
}

const STATUS_SYMBOLS: Record<TodoStatus, string> = {
  pending: "[ ]",
  in_progress: "[~]",
  completed: "[x]",
};

const STATUS_COLORS: Record<TodoStatus, string> = {
  pending: "gray",
  in_progress: "yellow",
  completed: "green",
};

function TodoItemDisplay({
  todo,
  index,
  theme,
}: {
  todo: TodoItem;
  index: number;
  theme: Theme;
}) {
  const symbol = STATUS_SYMBOLS[todo.status];
  const color = STATUS_COLORS[todo.status];

  return (
    <Box>
      <Text color={color}>{symbol}</Text>
      <Text color={todo.status === "completed" ? theme.muted : undefined}>
        {" "}
        {todo.content}
      </Text>
      {todo.status === "in_progress" && (
        <Text color="yellow" dimColor>
          {" "}
          ({todo.activeForm})
        </Text>
      )}
    </Box>
  );
}

export function TodoList({ theme }: TodoListProps) {
  const [todos, setTodos] = useState<TodoItem[]>(todoState.getTodos());

  useEffect(() => {
    // Subscribe to todo changes
    const unsubscribe = todoState.subscribe((newTodos) => {
      setTodos(newTodos);
    });
    return unsubscribe;
  }, []);

  if (todos.length === 0) {
    return null;
  }

  const completed = todos.filter((t) => t.status === "completed").length;
  const total = todos.length;
  const inProgress = todos.find((t) => t.status === "in_progress");

  return (
    <Box
      flexDirection="column"
      borderStyle="round"
      borderColor={theme.muted}
      paddingX={1}
      marginBottom={1}
    >
      <Box marginBottom={1}>
        <Text bold color={theme.primary}>
          Tasks
        </Text>
        <Text color={theme.muted}>
          {" "}
          ({completed}/{total})
        </Text>
        {inProgress && (
          <Text color="yellow" dimColor>
            {" "}- {inProgress.activeForm}
          </Text>
        )}
      </Box>

      {todos.map((todo, i) => (
        <TodoItemDisplay key={i} todo={todo} index={i} theme={theme} />
      ))}
    </Box>
  );
}

/**
 * Compact todo display - just shows current task and progress.
 */
export function TodoCompact({ theme }: TodoListProps) {
  const [todos, setTodos] = useState<TodoItem[]>(todoState.getTodos());

  useEffect(() => {
    const unsubscribe = todoState.subscribe((newTodos) => {
      setTodos(newTodos);
    });
    return unsubscribe;
  }, []);

  if (todos.length === 0) {
    return null;
  }

  const completed = todos.filter((t) => t.status === "completed").length;
  const total = todos.length;
  const inProgress = todos.find((t) => t.status === "in_progress");

  return (
    <Box marginBottom={1}>
      <Text color={theme.muted}>[</Text>
      <Text color="green">{completed}</Text>
      <Text color={theme.muted}>/{total}]</Text>
      {inProgress && (
        <Text color="yellow">
          {" "}{inProgress.activeForm}
        </Text>
      )}
    </Box>
  );
}
