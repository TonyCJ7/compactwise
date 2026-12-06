import { expect, test } from "claude-code/testing";
import type { PromptSubmitInput } from "claude-code";

import { CHECK_DECISIONS } from "../../constants/check.constants";
import { readBudget } from "../budget.utils";
import {
  decideAfterCheck,
  habitsOf,
  isCoveredByBudget,
  isTypedByPerson,
  parseBreak,
  parseEstimate,
  shouldCheck,
} from "../check.utils";
import { budgetedChatAt } from "../snapshot.test.utils";

const TYPED: PromptSubmitInput = {
  text: "Write a changelog",
  wait: false,
  origin: {
    kind: "composer",
  },
};

const promptOf = (text: string): PromptSubmitInput => ({
  ...TYPED,
  text,
});

test("the gate opens for a typed prompt when the requests left are at the large prompt size", () => {
  expect(readBudget(budgetedChatAt())?.requestsLeft).toBe(18);
  expect(shouldCheck(budgetedChatAt(), TYPED)).toBe(true);
});

test("the gate stays shut when the requests left are one above the large prompt size", () => {
  expect(shouldCheck(budgetedChatAt({ recentRequestCounts: [17, 17, 17, 17, 17] }), TYPED)).toBe(false);
});

test("the gate stays shut for a prompt a person did not type at the prompt", () => {
  const fromBridge: PromptSubmitInput = {
    ...TYPED,
    origin: {
      kind: "bridge",
    },
  };

  expect(shouldCheck(budgetedChatAt(), fromBridge)).toBe(false);
});

test("the gate stays shut for a slash command", () => {
  const command: PromptSubmitInput = {
    ...TYPED,
    command: {
      name: "review",
      args: "",
    },
  };

  expect(shouldCheck(budgetedChatAt(), command)).toBe(false);
});

test("the gate stays shut for a prompt the person does not see as typed", () => {
  const meta: PromptSubmitInput = {
    ...TYPED,
    isMeta: true,
  };

  expect(shouldCheck(budgetedChatAt(), meta)).toBe(false);
});

test("the gate stays shut for a prompt with an attachment, and an empty list of attachments passes", () => {
  const withImage: PromptSubmitInput = {
    ...TYPED,
    attachments: [
      {
        type: "image",
        mediaType: "image/png",
      },
    ],
  };
  const withNone: PromptSubmitInput = {
    ...TYPED,
    attachments: [],
  };

  expect(shouldCheck(budgetedChatAt(), withImage)).toBe(false);
  expect(shouldCheck(budgetedChatAt(), withNone)).toBe(true);
});

test("the gate stays shut for an @ at the start of a word, and an @ inside a word passes", () => {
  expect(shouldCheck(budgetedChatAt(), promptOf("@src/a.ts fix the import"))).toBe(false);
  expect(shouldCheck(budgetedChatAt(), promptOf("see @a.ts"))).toBe(false);
  expect(shouldCheck(budgetedChatAt(), promptOf("line one\n@a.ts"))).toBe(false);
  expect(shouldCheck(budgetedChatAt(), promptOf("mail me at a@b.co"))).toBe(true);
  expect(shouldCheck(budgetedChatAt(), promptOf("an @ alone"))).toBe(true);
});

test("the gate reads the typed text, so the editor's blocks neither open nor shut it", () => {
  expect(shouldCheck(budgetedChatAt(), promptOf("<ide_selection>see @a.ts</ide_selection>\nExplain"))).toBe(true);
  expect(shouldCheck(budgetedChatAt(), promptOf("<ide_selection>line 3</ide_selection>"))).toBe(false);
  expect(shouldCheck(budgetedChatAt(), promptOf("   "))).toBe(false);
});

test("the gate stays shut for a prompt typed into a running turn, which the person still typed", () => {
  const intoTurn: PromptSubmitInput = {
    ...TYPED,
    turnId: "made-up-turn",
  };

  expect(shouldCheck(budgetedChatAt(), intoTurn)).toBe(false);
  expect(isTypedByPerson(intoTurn)).toBe(true);
});

test("the gate stays shut while a turn runs", () => {
  expect(shouldCheck(budgetedChatAt({ isTurnRunning: true }), TYPED)).toBe(false);
});

test("the gate stays shut while a compact of the mod runs", () => {
  expect(shouldCheck(budgetedChatAt({ isCompacting: true }), TYPED)).toBe(false);
});

test("the gate stays shut without a budget", () => {
  expect(shouldCheck(budgetedChatAt({ model: "claude-unknown-1" }), TYPED)).toBe(false);
});

test("the gate stays shut when a compact would not shrink the chat", () => {
  expect(shouldCheck(budgetedChatAt({ context: { ...budgetedChatAt().context, tokens: 100000 } }), TYPED)).toBe(false);
});

test("the gate opens with no request left", () => {
  expect(shouldCheck(budgetedChatAt({ carriedDollars: 2.52 }), TYPED)).toBe(true);
});

const recordOf = (text: string, requests: number) => ({
  text,
  requests,
  dollars: 0.1,
  parts: null,
});

test("the habits hold the average to one decimal, the large prompt size and the last five typed examples", () => {
  const promptLog = [
    recordOf("first", 1),
    recordOf("second", 2),
    recordOf("", 3),
    recordOf("third", 3),
    recordOf("<task-notification>done</task-notification>", 4),
    recordOf("fourth", 4),
    recordOf("fifth", 5),
    recordOf("sixth", 6),
  ];

  const habits = habitsOf(budgetedChatAt({
    promptLog,
    recentRequestCounts: [1, 2, 4],
  }));

  expect(habits.averageRequests).toBe(2.3);
  expect(habits.largePromptSize).toBe(15);
  expect(habits.examples.map((example) => example.text)).toEqual(["second", "third", "fourth", "fifth", "sixth"]);
});

const typedLogOf = (counts: number[]) => counts.map((requests, index) => recordOf(`prompt ${index + 1}`, requests));

test("the largest prompts are the three with the most requests that the examples leave out, largest first", () => {
  const habits = habitsOf(budgetedChatAt({ promptLog: typedLogOf([1, 9, 2, 8, 3, 4, 5, 6, 7]) }));

  expect(habits.examples.map(({ requests }) => requests)).toEqual([3, 4, 5, 6, 7]);
  expect(habits.largest.map(({ requests }) => requests)).toEqual([9, 8, 2]);
});

test("of two older prompts with the same requests the newer is the larger one", () => {
  const habits = habitsOf(budgetedChatAt({ promptLog: typedLogOf([7, 7, 7, 7, 1, 1, 1, 1, 1]) }));

  expect(habits.largest.map(({ text }) => text)).toEqual(["prompt 4", "prompt 3", "prompt 2"]);
});

test("with five typed prompts or fewer there are no largest prompts", () => {
  expect(habitsOf(budgetedChatAt({ promptLog: typedLogOf([1, 9, 2, 8, 3]) })).largest).toEqual([]);
  expect(habitsOf(budgetedChatAt({ promptLog: typedLogOf([1, 9]) })).largest).toEqual([]);
  expect(habitsOf(budgetedChatAt({ promptLog: [] })).largest).toEqual([]);
});

test("an agent's turn and an empty text are never among the largest prompts", () => {
  const promptLog = [
    ...typedLogOf([1, 2, 3]),
    recordOf("<task-notification>done</task-notification>", 99),
    recordOf("", 98),
    ...typedLogOf([4, 5, 6, 7, 8]),
  ];

  expect(habitsOf(budgetedChatAt({ promptLog })).largest.map(({ requests }) => requests)).toEqual([3, 2, 1]);
});

test("with the option off the saved texts are not sent, and the average and the large prompt size stay", () => {
  const habits = habitsOf(budgetedChatAt({
    promptLog: typedLogOf([1, 9, 2, 8, 3, 4, 5, 6, 7]),
    options: {
      ...budgetedChatAt().options,
      keepsPromptText: false,
    },
  }));

  expect(habits.examples).toEqual([]);
  expect(habits.largest).toEqual([]);
  expect(habits.averageRequests).toBe(18);
  expect(habits.largePromptSize).toBe(18);
});

test("with no recent count there is no average, and a log without texts gives no example", () => {
  const habits = habitsOf(budgetedChatAt({
    promptLog: [
      {
        text: "",
        requests: 3,
        dollars: 0.1,
        parts: null,
      },
    ],
    recentRequestCounts: [],
  }));

  expect(habits.averageRequests).toBeNull();
  expect(habits.examples).toEqual([]);
  expect(habits.largest).toEqual([]);
});

test("the habits' large prompt size is the one the budget uses", () => {
  expect(habitsOf(budgetedChatAt()).largePromptSize).toBe(18);
});

test("an estimate is read from bare JSON, a code fence, prose around it, and a number as text", () => {
  expect(parseEstimate("{\"requests\": 12}")).toBe(12);
  expect(parseEstimate("```json\n{\"requests\": 12}\n```")).toBe(12);
  expect(parseEstimate("My estimate: {\"requests\": 12}. It edits two files.")).toBe(12);
  expect(parseEstimate("{\"requests\": \"12\"}")).toBe(12);
});

test("an estimate must be a whole number of one or more", () => {
  expect(parseEstimate("{\"requests\": 1}")).toBe(1);
  expect(parseEstimate("{\"requests\": 0}")).toBeNull();
  expect(parseEstimate("{\"requests\": 1.5}")).toBeNull();
  expect(parseEstimate("{\"requests\": -1}")).toBeNull();
  expect(parseEstimate("{\"requests\": \"-1\"}")).toBeNull();
  expect(parseEstimate("{\"requests\": \"twelve\"}")).toBeNull();
  expect(parseEstimate("{\"requests\": \"12 requests\"}")).toBeNull();
  expect(parseEstimate("{\"requests\": \"0x10\"}")).toBeNull();
  expect(parseEstimate("{\"requests\": \"1e1\"}")).toBeNull();
  expect(parseEstimate("{\"requests\": true}")).toBeNull();
  expect(parseEstimate("{\"requests\": null}")).toBeNull();
});

test("the object runs to the last closing brace, so a brace inside a text of the reply does not cut it", () => {
  expect(parseEstimate("{\"requests\": 12, \"why\": \"edits a } b\"}")).toBe(12);
});

test("a reply without one readable JSON object is no estimate", () => {
  expect(parseEstimate("")).toBeNull();
  expect(parseEstimate("12")).toBeNull();
  expect(parseEstimate("{\"requests\": 12")).toBeNull();
  expect(parseEstimate("} {\"requests\": 12")).toBeNull();
  expect(parseEstimate("{\"tokens\": 12}")).toBeNull();
});

test("a break verdict is read from bare JSON, a code fence, prose around it, and a confidence as text", () => {
  const verdict = {
    isBreak: true,
    confidence: 0.8,
  };

  expect(parseBreak("{\"break\": true, \"confidence\": 0.8}")).toEqual(verdict);
  expect(parseBreak("```json\n{\"break\": true, \"confidence\": 0.8}\n```")).toEqual(verdict);
  expect(parseBreak("Sure. {\"break\": true, \"confidence\": 0.8} Done.")).toEqual(verdict);
  expect(parseBreak("{\"break\": true, \"confidence\": \"0.8\"}")).toEqual(verdict);
  expect(parseBreak("{\"break\": false, \"confidence\": 0.3}")).toEqual({
    isBreak: false,
    confidence: 0.3,
  });
});

test("a confidence must lie from 0 to 1, both edges included", () => {
  expect(parseBreak("{\"break\": true, \"confidence\": 0}")?.confidence).toBe(0);
  expect(parseBreak("{\"break\": true, \"confidence\": 1}")?.confidence).toBe(1);
  expect(parseBreak("{\"break\": true, \"confidence\": -0.01}")).toBeNull();
  expect(parseBreak("{\"break\": true, \"confidence\": 1.01}")).toBeNull();
  expect(parseBreak("{\"break\": true, \"confidence\": 7}")).toBeNull();
  expect(parseBreak("{\"break\": true, \"confidence\": \"high\"}")).toBeNull();
  expect(parseBreak("{\"break\": true, \"confidence\": \"\"}")).toBeNull();
});

test("a break must be a boolean, and both fields must be there", () => {
  expect(parseBreak("{\"break\": \"true\", \"confidence\": 0.8}")).toBeNull();
  expect(parseBreak("{\"break\": 1, \"confidence\": 0.8}")).toBeNull();
  expect(parseBreak("{\"break\": true}")).toBeNull();
  expect(parseBreak("{\"confidence\": 0.8}")).toBeNull();
  expect(parseBreak("")).toBeNull();
  expect(parseBreak("Yes, a break.")).toBeNull();
});

test("an estimate below the requests left is covered by the budget, one equal to them is not", () => {
  expect(isCoveredByBudget(7, 8)).toBe(true);
  expect(isCoveredByBudget(8, 8)).toBe(false);
  expect(isCoveredByBudget(null, 8)).toBe(false);
  expect(isCoveredByBudget(1, 0)).toBe(false);
});

test("an estimate below the requests left sends the prompt, whatever the break check says", () => {
  expect(decideAfterCheck({
    requestsLeft: 8,
    estimate: 7,
    verdict: {
      isBreak: true,
      confidence: 0.9,
    },
  })).toBe(CHECK_DECISIONS.SEND);
});

test("an estimate at the requests left waits for the break check, which compacts from a confidence of 0.5", () => {
  const decisionAt = (confidence: number) => decideAfterCheck({
    requestsLeft: 8,
    estimate: 8,
    verdict: {
      isBreak: true,
      confidence,
    },
  });

  expect(decisionAt(0.5)).toBe(CHECK_DECISIONS.COMPACT);
  expect(decisionAt(0.49)).toBe(CHECK_DECISIONS.SEND);
});

test("no break, no verdict or no estimate with no verdict sends the prompt", () => {
  expect(decideAfterCheck({
    requestsLeft: 8,
    estimate: 9,
    verdict: {
      isBreak: false,
      confidence: 0.9,
    },
  })).toBe(CHECK_DECISIONS.SEND);
  expect(decideAfterCheck({
    requestsLeft: 8,
    estimate: 9,
    verdict: null,
  })).toBe(CHECK_DECISIONS.SEND);
  expect(decideAfterCheck({
    requestsLeft: 0,
    estimate: null,
    verdict: null,
  })).toBe(CHECK_DECISIONS.SEND);
});

test("with no estimate, a break check alone compacts", () => {
  expect(decideAfterCheck({
    requestsLeft: 0,
    estimate: null,
    verdict: {
      isBreak: true,
      confidence: 0.8,
    },
  })).toBe(CHECK_DECISIONS.COMPACT);
});
