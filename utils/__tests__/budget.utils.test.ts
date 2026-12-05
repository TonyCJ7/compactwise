import { expect, test } from "claude-code/testing";
import type { ContextCategory, SessionContextBreakdown } from "claude-code";

import { CACHE_LIFETIMES } from "../../constants/price.constants";
import { LEVELS } from "../../constants/view.constants";
import type { Budget } from "../../types/budget.types";
import type { Snapshot } from "../../types/snapshot.types";
import type { ContextReading, MayBeNull } from "../../types/state.types";
import {
  compactCostDollars,
  extraDollarsAt,
  fixedPartOf,
  isNearAutoCompact,
  isNearlyFull,
  largePromptSize,
  levelFor,
  readBudget,
  sizeAfterCompact,
  toAutoCompactReading,
} from "../budget.utils";
import { expectDollars } from "../money.test.utils";
import { snapshotAt } from "../snapshot.test.utils";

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

const breakdownOf = (
  categories: ContextCategory[],
  change: Partial<SessionContextBreakdown> = {},
): SessionContextBreakdown => ({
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
  ...change,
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

const MODEL = "claude-fable-5-2";
const LARGE_CONTEXT = 400000;
const SIZES = {
  contextTokens: 100000,
  writtenTokens: 75000,
};

const chatAt = (tokens: number, change: Partial<Snapshot> = {}): Snapshot => {
  return snapshotAt(tokens, {
    cache: {
      lifetime: CACHE_LIFETIMES.ONE_HOUR,
      expiresAt: null,
      isWarm: true,
    },
    compactedSizes: SIZES,
    ...change,
  });
};

const budgetOf = (snapshot: Snapshot): Budget => {
  const budget = readBudget(snapshot);

  if (budget === null) {
    throw new Error("expected a budget");
  }

  return budget;
};

const budgetWithRequestsLeft = (requestsLeft: MayBeNull<number>): Budget => {
  return {
    ...budgetOf(chatAt(LARGE_CONTEXT)),
    requestsLeft,
  };
};

test("the size after a compact is the measured one, else the fixed part plus 55K, else unknown", () => {
  expect(sizeAfterCompact(chatAt(LARGE_CONTEXT, { fixedPartTokens: 30000 }))).toBe(100000);
  expect(sizeAfterCompact(chatAt(LARGE_CONTEXT, {
    compactedSizes: null,
    fixedPartTokens: 45000,
  }))).toBe(100000);
  expect(sizeAfterCompact(chatAt(LARGE_CONTEXT, { compactedSizes: null }))).toBeNull();
});

test("a compact at 400K that leaves 100K costs the read, the summary and the write of the smaller chat", () => {
  const estimated = chatAt(LARGE_CONTEXT, {
    compactedSizes: null,
    fixedPartTokens: 45000,
  });
  const fiveMinutes = chatAt(LARGE_CONTEXT, {
    cache: {
      lifetime: CACHE_LIFETIMES.FIVE_MINUTES,
      expiresAt: null,
      isWarm: true,
    },
  });

  expectDollars(compactCostDollars(chatAt(LARGE_CONTEXT)) ?? Number.NaN, 1.68);
  expectDollars(compactCostDollars(estimated) ?? Number.NaN, 1.68);
  expectDollars(compactCostDollars(chatAt(LARGE_CONTEXT, { cache: null })) ?? Number.NaN, 1.68);
  expectDollars(compactCostDollars(fiveMinutes) ?? Number.NaN, 1.23);
  expectDollars(compactCostDollars(chatAt(LARGE_CONTEXT, {
    compactedSizes: {
      contextTokens: 100000,
      writtenTokens: 50000,
    },
  })) ?? Number.NaN, 1.28);
});

test("a compact has no cost without a price or a size after it", () => {
  expect(compactCostDollars(chatAt(LARGE_CONTEXT, { model: "claude-unknown-1" }))).toBeNull();
  expect(compactCostDollars(chatAt(LARGE_CONTEXT, { model: null }))).toBeNull();
  expect(compactCostDollars(chatAt(LARGE_CONTEXT, { compactedSizes: null }))).toBeNull();
});

test("the extra per request is the read at the size given minus the read after a compact, on that model", () => {
  const snapshot = chatAt(LARGE_CONTEXT);

  expectDollars(extraDollarsAt(LARGE_CONTEXT, MODEL, snapshot), 0.06);
  expectDollars(extraDollarsAt(LARGE_CONTEXT, "claude-opus-5", snapshot), 0.15);
  expect(extraDollarsAt(100000, MODEL, snapshot)).toBe(0);
  expect(extraDollarsAt(50000, MODEL, snapshot)).toBe(0);
  expect(extraDollarsAt(LARGE_CONTEXT, "claude-unknown-1", snapshot)).toBe(0);
  expect(extraDollarsAt(LARGE_CONTEXT, null, snapshot)).toBe(0);
  expect(extraDollarsAt(LARGE_CONTEXT, MODEL, chatAt(LARGE_CONTEXT, { compactedSizes: null }))).toBe(0);
});

test("with $0.60 carried the budget is $1.08, which is 18 requests at $0.06", () => {
  const budget = budgetOf(chatAt(LARGE_CONTEXT, { carriedDollars: 0.6 }));

  expect(budget.sizeAfterTokens).toBe(100000);
  expectDollars(budget.perRequestDollars, 0.08);
  expectDollars(budget.perRequestAfterDollars, 0.02);
  expectDollars(budget.extraPerRequestDollars, 0.06);
  expectDollars(budget.carriedDollars, 0.6);
  expectDollars(budget.compactCostDollars, 1.68);
  expectDollars(budget.budgetDollars, 1.08);
  expect(budget.requestsLeft).toBe(18);
  expect(budget.overspendDollars).toBe(0);
});

test("a budget that floating point leaves a hair under a whole number of requests still counts that request", () => {
  expect(budgetOf(chatAt(LARGE_CONTEXT, { carriedDollars: 0.78 })).requestsLeft).toBe(15);
  expect(budgetOf(chatAt(LARGE_CONTEXT, { carriedDollars: 1.62 })).requestsLeft).toBe(1);
});

test("a budget of exactly zero leaves no request, and carried above the compact cost is overspent", () => {
  const spent = budgetOf(chatAt(LARGE_CONTEXT, { carriedDollars: 1.68 }));
  const overspent = budgetOf(chatAt(LARGE_CONTEXT, { carriedDollars: 2.52 }));

  expect(spent.requestsLeft).toBe(0);
  expect(spent.overspendDollars).toBe(0);
  expectDollars(overspent.budgetDollars, -0.84);
  expect(overspent.requestsLeft).toBe(0);
  expectDollars(overspent.overspendDollars, 0.84);
});

test("a chat no bigger than a compacted chat has no extra cost, no requests left and no overspend", () => {
  const small = budgetOf(chatAt(50000, { carriedDollars: 2.52 }));
  const even = budgetOf(chatAt(100000));

  expect(small.extraPerRequestDollars).toBe(0);
  expect(small.requestsLeft).toBeNull();
  expect(small.overspendDollars).toBe(0);
  expect(even.extraPerRequestDollars).toBe(0);
  expect(even.requestsLeft).toBeNull();
});

test("there is no budget without a price or a size after a compact", () => {
  expect(readBudget(chatAt(LARGE_CONTEXT, { model: "claude-unknown-1" }))).toBeNull();
  expect(readBudget(chatAt(LARGE_CONTEXT, { model: null }))).toBeNull();
  expect(readBudget(chatAt(LARGE_CONTEXT, { compactedSizes: null }))).toBeNull();
});

test("the large prompt size is the count three in four of the last 20 prompts stay at or under", () => {
  const oneToTwenty = Array.from({ length: 20 }, (_, index) => index + 1);
  const olderLargeCounts = [400, 400, 400, 400, 400];

  expect(largePromptSize(oneToTwenty)).toBe(15);
  expect(largePromptSize([2, 2, 2, 40, 3])).toBe(3);
  expect(largePromptSize([...olderLargeCounts, ...oneToTwenty.reverse()])).toBe(15);
});

test("with fewer than five counts the large prompt size is 15", () => {
  expect(largePromptSize([])).toBe(15);
  expect(largePromptSize([1, 2, 3, 4])).toBe(15);
  expect(largePromptSize([60, 60, 60, 60])).toBe(15);
});

test("the level is green above the large prompt size, yellow at or below it, red with no request left", () => {
  const context = chatAt(LARGE_CONTEXT).context;

  expect(levelFor(budgetWithRequestsLeft(18), context, 15)).toBe(LEVELS.CALM);
  expect(levelFor(budgetWithRequestsLeft(18), context, 17)).toBe(LEVELS.CALM);
  expect(levelFor(budgetWithRequestsLeft(18), context, 18)).toBe(LEVELS.NEAR);
  expect(levelFor(budgetWithRequestsLeft(18), context, 20)).toBe(LEVELS.NEAR);
  expect(levelFor(budgetWithRequestsLeft(1), context, 15)).toBe(LEVELS.NEAR);
  expect(levelFor(budgetWithRequestsLeft(0), context, 15)).toBe(LEVELS.PAST);
});

test("the level is green with no budget or no requests left to count, and red from 90% full", () => {
  const nearlyFull = chatAt(895000).context;
  const justBelow = chatAt(894999).context;

  expect(levelFor(null, chatAt(LARGE_CONTEXT).context, 15)).toBe(LEVELS.CALM);
  expect(levelFor(budgetWithRequestsLeft(null), chatAt(LARGE_CONTEXT).context, 15)).toBe(LEVELS.CALM);
  expect(levelFor(null, justBelow, 15)).toBe(LEVELS.CALM);
  expect(levelFor(null, nearlyFull, 15)).toBe(LEVELS.PAST);
  expect(levelFor(budgetWithRequestsLeft(18), nearlyFull, 15)).toBe(LEVELS.PAST);
});

const autoCompactBreakdown = (change: Partial<SessionContextBreakdown>): SessionContextBreakdown => {
  return breakdownOf([], {
    rawMaxTokens: 400000,
    autoCompactThreshold: 367000,
    ...change,
  });
};

const contextNearAutoCompact = (tokens: number): ContextReading => {
  return {
    tokens,
    window: 1000000,
    isEstimated: false,
    autoCompact: {
      atTokens: 967000,
      windowTokens: 1000000,
    },
  };
};

test("the auto-compact reading is the threshold and the compaction window of the breakdown", () => {
  expect(toAutoCompactReading(autoCompactBreakdown({}))).toEqual({
    atTokens: 367000,
    windowTokens: 400000,
  });
  expect(toAutoCompactReading(autoCompactBreakdown({ autoCompactThreshold: 1 }))?.atTokens).toBe(1);
});

test("there is no auto-compact reading without a breakdown, with auto-compact off, or with no usable threshold", () => {
  expect(toAutoCompactReading(undefined)).toBeNull();
  expect(toAutoCompactReading(autoCompactBreakdown({ isAutoCompactEnabled: false }))).toBeNull();
  expect(toAutoCompactReading(autoCompactBreakdown({ autoCompactThreshold: undefined }))).toBeNull();
  expect(toAutoCompactReading(autoCompactBreakdown({ autoCompactThreshold: 0 }))).toBeNull();
  expect(toAutoCompactReading(autoCompactBreakdown({ autoCompactThreshold: -1 }))).toBeNull();
  expect(toAutoCompactReading(autoCompactBreakdown({ autoCompactThreshold: Number.NaN }))).toBeNull();
  expect(toAutoCompactReading(autoCompactBreakdown({ autoCompactThreshold: Number.POSITIVE_INFINITY }))).toBeNull();
});

test("near auto-compact starts at the size that reads 90% of the threshold, and never with auto-compact off", () => {
  expect(isNearAutoCompact(contextNearAutoCompact(865464))).toBe(false);
  expect(isNearAutoCompact(contextNearAutoCompact(865465))).toBe(true);
  expect(isNearAutoCompact(chatAt(950000).context)).toBe(false);
});

test("with auto-compact on a context is never nearly full, so only the budget turns the level red", () => {
  const context = contextNearAutoCompact(950000);

  expect(isNearlyFull(context)).toBe(false);
  expect(isNearlyFull(chatAt(950000).context)).toBe(true);
  expect(levelFor(budgetWithRequestsLeft(18), context, 15)).toBe(LEVELS.CALM);
  expect(levelFor(budgetWithRequestsLeft(0), context, 15)).toBe(LEVELS.PAST);
});
