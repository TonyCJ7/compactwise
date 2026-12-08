import { expect, test } from "claude-code/testing";

import type { PromptRecord } from "../../types/state.types";
import { expectDollars } from "../money.test.utils";
import { agentMarkerOf, foldAgentTurns, isAgentTurn, runningTurnTextOf } from "../prompt.utils";

const TYPED_TURN: PromptRecord = {
  text: "Rename the parser's entry point",
  requests: 3,
  dollars: 0.25,
  parts: {
    cacheRead: 0.125,
    cacheWrite: 0.0625,
    output: 0.05,
    input: 0.0125,
  },
};
const TASK_NOTICE_TURN: PromptRecord = {
  text: "<task-notification>The build in the background finished.</task-notification>",
  requests: 2,
  dollars: 0.5,
  parts: {
    cacheRead: 0.25,
    cacheWrite: 0.125,
    output: 0.1,
    input: 0.025,
  },
};
const AGENT_MESSAGE_TURN: PromptRecord = {
  text: "<agent-message from=\"made-up-agent\">The tests pass.</agent-message>",
  requests: 4,
  dollars: 0.125,
  parts: null,
};

test("the marker of a turn is the agent prefix its text starts with", () => {
  expect(agentMarkerOf(TASK_NOTICE_TURN.text)).toBe("<task-notification>");
  expect(agentMarkerOf(AGENT_MESSAGE_TURN.text)).toBe("<agent-message");
  expect(agentMarkerOf(TYPED_TURN.text)).toBeUndefined();
  expect(agentMarkerOf(` ${TASK_NOTICE_TURN.text}`)).toBeUndefined();
  expect(agentMarkerOf("")).toBeUndefined();
});

test("a turn an agent or a background task raised is an agent turn", () => {
  expect(isAgentTurn(TASK_NOTICE_TURN.text)).toBe(true);
  expect(isAgentTurn(AGENT_MESSAGE_TURN.text)).toBe(true);
  expect(isAgentTurn(TYPED_TURN.text)).toBe(false);
  expect(isAgentTurn(`Explain ${TASK_NOTICE_TURN.text}`)).toBe(false);
});

test("an agent's turn adds its requests and dollars to the prompt before it", () => {
  const nextTyped: PromptRecord = {
    text: "Now update the README",
    requests: 1,
    dollars: 0.0625,
    parts: null,
  };

  const prompts = foldAgentTurns([TYPED_TURN, TASK_NOTICE_TURN, nextTyped]);

  expect(prompts.map((prompt) => prompt.text)).toEqual([TYPED_TURN.text, nextTyped.text]);
  expect(prompts.map((prompt) => prompt.requests)).toEqual([5, 1]);
  expectDollars(prompts[0]?.dollars ?? Number.NaN, 0.75);
  expectDollars(prompts[1]?.dollars ?? Number.NaN, 0.0625);
});

test("several agent turns in a row all fold into the one prompt before them", () => {
  const prompts = foldAgentTurns([TYPED_TURN, TASK_NOTICE_TURN, AGENT_MESSAGE_TURN]);

  expect(prompts.map((prompt) => prompt.requests)).toEqual([9]);
  expectDollars(prompts[0]?.dollars ?? Number.NaN, 0.875);
});

test("an agent's turn adds its cost parts to the prompt before it, part by part", () => {
  const [prompt] = foldAgentTurns([TYPED_TURN, TASK_NOTICE_TURN]);

  expectDollars(prompt?.parts?.cacheRead ?? Number.NaN, 0.375);
  expectDollars(prompt?.parts?.cacheWrite ?? Number.NaN, 0.1875);
  expectDollars(prompt?.parts?.output ?? Number.NaN, 0.15);
  expectDollars(prompt?.parts?.input ?? Number.NaN, 0.0375);
});

test("a fold with a turn whose parts are unknown has no parts, and keeps its total", () => {
  const [prompt] = foldAgentTurns([TYPED_TURN, AGENT_MESSAGE_TURN]);

  expect(prompt?.parts).toBeNull();
  expectDollars(prompt?.dollars ?? Number.NaN, 0.375);
});

test("an agent's turn with no prompt before it stays as its own row", () => {
  const prompts = foldAgentTurns([AGENT_MESSAGE_TURN, TYPED_TURN]);

  expect(prompts).toEqual([AGENT_MESSAGE_TURN, TYPED_TURN]);
});

test("an empty list stays empty", () => {
  expect(foldAgentTurns([])).toEqual([]);
});

test("with the text kept, a turn keeps the preview of what the person typed", () => {
  const selection = "<ide_selection>The user selected line 3 of made-up.ts</ide_selection>\n";
  const browserBlock = "<browser_instruction>x</browser_instruction>";

  expect(runningTurnTextOf(`${selection}${TYPED_TURN.text}`, true)).toBe(TYPED_TURN.text);
  expect(runningTurnTextOf(`${browserBlock}${TYPED_TURN.text}`, true)).toBe(TYPED_TURN.text);
  expect(runningTurnTextOf("a".repeat(70), true)).toBe("a".repeat(60));
  expect(runningTurnTextOf(TASK_NOTICE_TURN.text, true)).toBe(TASK_NOTICE_TURN.text.slice(0, 60));
});

test("without the text, only an agent's marker is kept, so its turn still folds", () => {
  expect(runningTurnTextOf(TYPED_TURN.text, false)).toBe("");
  expect(runningTurnTextOf(`Explain ${TASK_NOTICE_TURN.text}`, false)).toBe("");
  expect(runningTurnTextOf(TASK_NOTICE_TURN.text, false)).toBe("<task-notification>");
  expect(runningTurnTextOf(AGENT_MESSAGE_TURN.text, false)).toBe("<agent-message");
  expect(isAgentTurn(runningTurnTextOf(TASK_NOTICE_TURN.text, false))).toBe(true);
});
