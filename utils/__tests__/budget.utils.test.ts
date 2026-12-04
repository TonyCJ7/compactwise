import { expect, test } from "claude-code/testing";
import type { ContextCategory, SessionContextBreakdown } from "claude-code";

import { fixedPartOf } from "../budget.utils";

const SYSTEM_PROMPT: ContextCategory = {
  id: "system_prompt",
  name: "System prompt",
  tokens: 3000,
  color: "gray",
  isDeferred: false,
  kind: "used",
};
const SYSTEM_TOOLS: ContextCategory = {
  id: "system_tools",
  name: "System tools",
  tokens: 12000,
  color: "gray",
  isDeferred: false,
  kind: "used",
};
const MESSAGES: ContextCategory = {
  id: "messages",
  name: "Messages",
  tokens: 50000,
  color: "purple",
  isDeferred: false,
  kind: "used",
};
const FREE_SPACE: ContextCategory = {
  id: "free_space",
  name: "Free space",
  tokens: 935000,
  color: "gray",
  isDeferred: false,
  kind: "free",
};

const breakdownOf = (categories: ContextCategory[]): SessionContextBreakdown => ({
  categories,
  totalTokens: 65000,
  maxTokens: 1000000,
  rawMaxTokens: 1000000,
  autocompactSource: "model-default",
  percentage: 6.5,
  gridRows: [],
  model: "claude-fable-5-2",
  memoryFiles: [],
  mcpTools: [],
  agents: [],
  isAutoCompactEnabled: true,
  apiUsage: null,
});

test("the fixed part is every used row but the messages", () => {
  expect(fixedPartOf(breakdownOf([SYSTEM_PROMPT, SYSTEM_TOOLS, MESSAGES, FREE_SPACE]))).toBe(15000);
});

test("no breakdown, no used row, or a used row without an id gives no fixed part", () => {
  const unnamed: ContextCategory = {
    name: "Something new",
    tokens: 100,
    color: "gray",
    isDeferred: false,
    kind: "used",
  };

  expect(fixedPartOf(undefined)).toBeNull();
  expect(fixedPartOf(breakdownOf([FREE_SPACE]))).toBeNull();
  expect(fixedPartOf(breakdownOf([SYSTEM_PROMPT, unnamed, MESSAGES]))).toBeNull();
});
