/**
 * Tests for AskUserQuestionTool and question channel.
 */

import { describe, test, expect, beforeEach } from "vitest";
import { AskUserQuestionTool } from "../ask-user-question.ts";
import {
  generateQuestionId,
  createPendingQuestion,
  submitQuestionAnswer,
  cancelQuestion,
  getPendingQuestion,
  hasPendingQuestions,
  clearPendingQuestions,
} from "../../agent/question-channel.ts";

describe("AskUserQuestionTool", () => {
  const tool = new AskUserQuestionTool();

  test("has correct name", () => {
    expect(tool.name).toBe("AskUserQuestion");
  });

  test("has correct API format", () => {
    const def = tool.toAPIFormat();
    expect(def.name).toBe("AskUserQuestion");
    expect(def.input_schema.required).toContain("questions");
  });

  test("input schema has questions array", () => {
    const schema = tool.inputSchema;
    expect(schema.properties).toHaveProperty("questions");
    expect(schema.properties?.questions?.type).toBe("array");
  });

  test("returns waiting result with metadata", async () => {
    const result = await tool.execute({
      questions: [
        {
          question: "What is your preference?",
          header: "Preference",
          options: [
            { label: "Option A" },
            { label: "Option B" },
          ],
          multiSelect: false,
        },
      ],
    });

    expect(result.isError).toBe(false);
    expect(result.content).toContain("Waiting for user input");
    expect(result.metadata?.waitingForInput).toBe(true);
    expect(result.metadata?.questionId).toBeDefined();
    expect(result.metadata?.questions).toHaveLength(1);
  });

  test("returns error for empty questions array", async () => {
    const result = await tool.execute({
      questions: [],
    });

    expect(result.isError).toBe(true);
    expect(result.content).toContain("At least one question is required");
  });

  test("returns error for too many questions", async () => {
    const result = await tool.execute({
      questions: [
        { question: "Q1", header: "H1", options: [{ label: "A" }, { label: "B" }], multiSelect: false },
        { question: "Q2", header: "H2", options: [{ label: "A" }, { label: "B" }], multiSelect: false },
        { question: "Q3", header: "H3", options: [{ label: "A" }, { label: "B" }], multiSelect: false },
        { question: "Q4", header: "H4", options: [{ label: "A" }, { label: "B" }], multiSelect: false },
        { question: "Q5", header: "H5", options: [{ label: "A" }, { label: "B" }], multiSelect: false },
      ],
    });

    expect(result.isError).toBe(true);
    expect(result.content).toContain("Maximum 4 questions allowed");
  });

  test("returns error for too few options", async () => {
    const result = await tool.execute({
      questions: [
        {
          question: "Q1",
          header: "H1",
          options: [{ label: "Only one" }],
          multiSelect: false,
        },
      ],
    });

    expect(result.isError).toBe(true);
    expect(result.content).toContain("must have at least 2 options");
  });

  test("returns error for too many options", async () => {
    const result = await tool.execute({
      questions: [
        {
          question: "Q1",
          header: "H1",
          options: [
            { label: "A" },
            { label: "B" },
            { label: "C" },
            { label: "D" },
            { label: "E" },
          ],
          multiSelect: false,
        },
      ],
    });

    expect(result.isError).toBe(true);
    expect(result.content).toContain("can have at most 4 options");
  });

  test("isWaitingForInput returns true for waiting result", async () => {
    const result = await tool.execute({
      questions: [
        {
          question: "Q1",
          header: "H1",
          options: [{ label: "A" }, { label: "B" }],
          multiSelect: false,
        },
      ],
    });

    expect(AskUserQuestionTool.isWaitingForInput(result)).toBe(true);
  });

  test("isWaitingForInput returns false for error result", async () => {
    const result = await tool.execute({
      questions: [],
    });

    expect(AskUserQuestionTool.isWaitingForInput(result)).toBe(false);
  });

  test("createAnsweredResult formats answers correctly", () => {
    const questions = [
      {
        question: "What color?",
        header: "Color",
        options: [{ label: "Red" }, { label: "Blue" }],
        multiSelect: false,
      },
    ];

    const answers = { Color: ["Blue"] };
    const result = AskUserQuestionTool.createAnsweredResult(questions, answers);

    expect(result.isError).toBe(false);
    expect(result.content).toContain("User answered");
    expect(result.content).toContain("Color: Blue");
    expect(result.metadata?.answers).toEqual(answers);
  });

  test("createAnsweredResult handles multiple selections", () => {
    const questions = [
      {
        question: "What colors?",
        header: "Colors",
        options: [{ label: "Red" }, { label: "Blue" }, { label: "Green" }],
        multiSelect: true,
      },
    ];

    const answers = { Colors: ["Red", "Green"] };
    const result = AskUserQuestionTool.createAnsweredResult(questions, answers);

    expect(result.content).toContain("Colors: Red, Green");
  });
});

describe("Question Channel", () => {
  beforeEach(() => {
    clearPendingQuestions();
  });

  test("generateQuestionId creates unique IDs", () => {
    const id1 = generateQuestionId();
    const id2 = generateQuestionId();

    expect(id1).not.toBe(id2);
    expect(id1).toMatch(/^q_\d+_[a-z0-9]+$/);
  });

  test("createPendingQuestion adds to pending map", () => {
    const id = "test_question";
    const questions = [
      {
        question: "Test?",
        header: "Test",
        options: [{ label: "A" }, { label: "B" }],
        multiSelect: false,
      },
    ];

    // Create pending question and ignore rejection (will be cleared in afterEach)
    createPendingQuestion(id, questions).catch(() => {});

    expect(hasPendingQuestions()).toBe(true);
    expect(getPendingQuestion(id)).toBeDefined();
  });

  test("submitQuestionAnswer resolves promise", async () => {
    const id = "test_question";
    const questions = [
      {
        question: "Test?",
        header: "Test",
        options: [{ label: "A" }, { label: "B" }],
        multiSelect: false,
      },
    ];

    const promise = createPendingQuestion(id, questions);
    const answers = { Test: ["A"] };

    submitQuestionAnswer(id, answers);
    const result = await promise;

    expect(result).toEqual(answers);
    expect(hasPendingQuestions()).toBe(false);
  });

  test("submitQuestionAnswer returns false for unknown ID", () => {
    const result = submitQuestionAnswer("unknown", { Test: ["A"] });
    expect(result).toBe(false);
  });

  test("cancelQuestion rejects promise", async () => {
    const id = "test_question";
    const questions = [
      {
        question: "Test?",
        header: "Test",
        options: [{ label: "A" }, { label: "B" }],
        multiSelect: false,
      },
    ];

    const promise = createPendingQuestion(id, questions);
    cancelQuestion(id);

    await expect(promise).rejects.toThrow("Question cancelled");
    expect(hasPendingQuestions()).toBe(false);
  });

  test("cancelQuestion returns false for unknown ID", () => {
    const result = cancelQuestion("unknown");
    expect(result).toBe(false);
  });

  test("getPendingQuestion returns undefined for unknown ID", () => {
    expect(getPendingQuestion("unknown")).toBeUndefined();
  });

  test("hasPendingQuestions returns false when empty", () => {
    expect(hasPendingQuestions()).toBe(false);
  });

  test("clearPendingQuestions rejects all pending", async () => {
    const promise1 = createPendingQuestion("q1", []);
    const promise2 = createPendingQuestion("q2", []);

    clearPendingQuestions();

    await expect(promise1).rejects.toThrow("Questions cleared");
    await expect(promise2).rejects.toThrow("Questions cleared");
    expect(hasPendingQuestions()).toBe(false);
  });
});
