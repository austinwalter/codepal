/**
 * User question component for interactive prompts.
 */

import React, { useState, useEffect } from "react";
import { Box, Text, useInput } from "ink";
import TextInput from "ink-text-input";
import type { Theme } from "../config/themes.ts";
import type { UserQuestion as UserQuestionType } from "../agent/events.ts";
import { logger } from "../utils/logger.ts";

const log = logger.child("UserQuestion");

interface UserQuestionProps {
  theme: Theme;
  questionId: string;
  questions: UserQuestionType[];
  onSubmit: (questionId: string, answers: Record<string, string[]>) => void;
  onCancel: (questionId: string) => void;
}

export function UserQuestion({
  theme,
  questionId,
  questions,
  onSubmit,
  onCancel,
}: UserQuestionProps) {
  // Track which question we're on
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  // Track selected options for each question (by header)
  const [selections, setSelections] = useState<Record<string, Set<number>>>({});
  // Track "Other" text for each question
  const [otherText, setOtherText] = useState<Record<string, string>>({});
  // Track if "Other" is selected for each question
  const [otherSelected, setOtherSelected] = useState<Record<string, boolean>>({});
  // Track focused option index
  const [focusedOption, setFocusedOption] = useState(0);
  // Track if we're editing "Other" text
  const [editingOther, setEditingOther] = useState(false);

  // Track mount/unmount for debugging
  useEffect(() => {
    log.debug("Mounted", { questionId, questionCount: questions.length });
    return () => {
      log.debug("Unmounting", { questionId });
    };
  }, [questionId]);

  // Guard against empty questions array
  if (questions.length === 0) {
    log.warn("Empty questions array");
    return null;
  }

  const currentQuestion = questions[currentQuestionIndex]!;
  const optionCount = currentQuestion.options.length + 1; // +1 for "Other"

  const getCurrentSelections = () => {
    return selections[currentQuestion.header] ?? new Set();
  };

  const isOptionSelected = (index: number) => {
    if (index === currentQuestion.options.length) {
      // "Other" option
      return otherSelected[currentQuestion.header] ?? false;
    }
    return getCurrentSelections().has(index);
  };

  const toggleOption = (index: number) => {
    if (index === currentQuestion.options.length) {
      // Toggle "Other"
      setOtherSelected((prev) => ({
        ...prev,
        [currentQuestion.header]: !prev[currentQuestion.header],
      }));
      if (!otherSelected[currentQuestion.header]) {
        setEditingOther(true);
      }
      return;
    }

    const current = getCurrentSelections();
    const newSelections = new Set(current);

    if (currentQuestion.multiSelect) {
      // Multi-select: toggle
      if (newSelections.has(index)) {
        newSelections.delete(index);
      } else {
        newSelections.add(index);
      }
    } else {
      // Single-select: replace
      newSelections.clear();
      newSelections.add(index);
      // Also clear "Other" if selecting a regular option
      setOtherSelected((prev) => ({
        ...prev,
        [currentQuestion.header]: false,
      }));
    }

    setSelections((prev) => ({
      ...prev,
      [currentQuestion.header]: newSelections,
    }));
  };

  const submitCurrentQuestion = () => {
    // Collect selected values for current question
    const selected = getCurrentSelections();
    const values: string[] = [];

    for (const idx of selected) {
      values.push(currentQuestion.options[idx]!.label);
    }

    if (otherSelected[currentQuestion.header] && otherText[currentQuestion.header]) {
      values.push(otherText[currentQuestion.header]!);
    }

    if (values.length === 0) {
      // Must select at least one option
      return;
    }

    if (currentQuestionIndex < questions.length - 1) {
      // Move to next question
      setCurrentQuestionIndex((prev) => prev + 1);
      setFocusedOption(0);
      setEditingOther(false);
    } else {
      // Submit all answers
      const answers: Record<string, string[]> = {};
      for (let i = 0; i < questions.length; i++) {
        const q = questions[i]!;
        const qSelections = selections[q.header] ?? new Set();
        const qValues: string[] = [];
        for (const idx of qSelections) {
          qValues.push(q.options[idx]!.label);
        }
        if (otherSelected[q.header] && otherText[q.header]) {
          qValues.push(otherText[q.header]!);
        }
        answers[q.header] = qValues;
      }
      // Include current question's answers
      answers[currentQuestion.header] = values;
      onSubmit(questionId, answers);
    }
  };

  useInput((input, key) => {
    if (editingOther) {
      if (key.escape) {
        setEditingOther(false);
      }
      return; // Let TextInput handle other keys
    }

    if (key.escape) {
      onCancel(questionId);
      return;
    }

    if (key.upArrow) {
      setFocusedOption((prev) => (prev > 0 ? prev - 1 : optionCount - 1));
    } else if (key.downArrow) {
      setFocusedOption((prev) => (prev < optionCount - 1 ? prev + 1 : 0));
    } else if (input === " " || key.return) {
      if (focusedOption === currentQuestion.options.length) {
        // "Other" option - start editing
        toggleOption(focusedOption);
      } else if (key.return && !currentQuestion.multiSelect) {
        // Single-select: select and submit
        toggleOption(focusedOption);
        // Small delay to show selection, then submit
        setTimeout(submitCurrentQuestion, 100);
      } else {
        toggleOption(focusedOption);
      }
    } else if (key.tab || (key.return && currentQuestion.multiSelect)) {
      submitCurrentQuestion();
    }
  });

  return (
    <Box flexDirection="column" marginTop={1}>
      {/* Question header */}
      <Box marginBottom={1}>
        <Text color={theme.primary} bold>
          {theme.symbols.question ?? "?"}{" "}
        </Text>
        <Text color={theme.accent} bold>
          [{currentQuestion.header}]
        </Text>
        <Text> {currentQuestion.question}</Text>
      </Box>

      {/* Options */}
      <Box flexDirection="column" marginLeft={2}>
        {currentQuestion.options.map((option, index) => {
          const isFocused = focusedOption === index;
          const isSelected = isOptionSelected(index);

          return (
            <Box key={index}>
              <Text color={isFocused ? theme.primary : theme.muted}>
                {isFocused ? ">" : " "}{" "}
              </Text>
              <Text color={isSelected ? theme.success : undefined}>
                {currentQuestion.multiSelect
                  ? isSelected
                    ? "[x]"
                    : "[ ]"
                  : isSelected
                    ? "(o)"
                    : "( )"}{" "}
              </Text>
              <Text bold={isFocused}>{option.label}</Text>
              {option.description && (
                <Text color={theme.muted}> - {option.description}</Text>
              )}
            </Box>
          );
        })}

        {/* "Other" option */}
        <Box>
          <Text color={focusedOption === currentQuestion.options.length ? theme.primary : theme.muted}>
            {focusedOption === currentQuestion.options.length ? ">" : " "}{" "}
          </Text>
          <Text color={otherSelected[currentQuestion.header] ? theme.success : undefined}>
            {currentQuestion.multiSelect
              ? otherSelected[currentQuestion.header]
                ? "[x]"
                : "[ ]"
              : otherSelected[currentQuestion.header]
                ? "(o)"
                : "( )"}{" "}
          </Text>
          <Text bold={focusedOption === currentQuestion.options.length}>Other: </Text>
          {editingOther ? (
            <TextInput
              value={otherText[currentQuestion.header] ?? ""}
              onChange={(val) =>
                setOtherText((prev) => ({ ...prev, [currentQuestion.header]: val }))
              }
              onSubmit={() => {
                setEditingOther(false);
                if (!currentQuestion.multiSelect) {
                  submitCurrentQuestion();
                }
              }}
              placeholder="Type your answer..."
            />
          ) : (
            <Text color={theme.muted}>
              {otherText[currentQuestion.header] || "(type custom answer)"}
            </Text>
          )}
        </Box>
      </Box>

      {/* Instructions */}
      <Box marginTop={1} marginLeft={2}>
        <Text color={theme.muted} dimColor>
          {currentQuestion.multiSelect
            ? "Space to toggle, Enter/Tab to continue"
            : "Enter to select"}
          {" | Esc to cancel"}
          {questions.length > 1 &&
            ` | Question ${currentQuestionIndex + 1}/${questions.length}`}
        </Text>
      </Box>
    </Box>
  );
}
