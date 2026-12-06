import { expect, test } from "claude-code/testing";

import { AGENT_TURN_PREFIXES } from "../../constants/prompt.constants";
import { CACHE_LIFETIMES } from "../../constants/price.constants";
import { toCompactedSizes, toKeptCache, toKeptDollars, toPrompts, toRecentList, toSettings } from "../kept.utils";

const TYPED_PROMPT = {
  text: "Rename the parser's entry point",
  requests: 3,
  dollars: 0.25,
};
const SIZES = {
  contextTokens: 100000,
  writtenTokens: 75000,
};
const CACHE = {
  lifetime: CACHE_LIFETIMES.ONE_HOUR,
  expiresAt: 5000000000,
  isWarm: true,
};

test("a kept log that is not a list is an empty log", () => {
  expect(toPrompts(undefined)).toEqual([]);
  expect(toPrompts(null)).toEqual([]);
  expect(toPrompts("a log")).toEqual([]);
  expect(toPrompts(42)).toEqual([]);
  expect(toPrompts({ 0: TYPED_PROMPT })).toEqual([]);
});

test("a valid kept log comes back equal", () => {
  const log = [
    TYPED_PROMPT,
    {
      text: "",
      requests: 1,
      dollars: 0,
    },
    {
      text: AGENT_TURN_PREFIXES[0],
      requests: 2,
      dollars: 0.5,
    },
  ];

  expect(toPrompts(log)).toEqual(log);
});

test("a prompt needs a whole request count of one or more", () => {
  const withRequests = (requests: unknown) => ({
    ...TYPED_PROMPT,
    requests,
  });

  expect(toPrompts([withRequests(1)])).toEqual([withRequests(1)]);
  expect(toPrompts([withRequests(0)])).toEqual([]);
  expect(toPrompts([withRequests(-2)])).toEqual([]);
  expect(toPrompts([withRequests(1.5)])).toEqual([]);
  expect(toPrompts([withRequests(Number.NaN)])).toEqual([]);
  expect(toPrompts([withRequests(Number.POSITIVE_INFINITY)])).toEqual([]);
  expect(toPrompts([withRequests("3")])).toEqual([]);
});

test("a prompt needs dollars of zero or more", () => {
  const withDollars = (dollars: unknown) => ({
    ...TYPED_PROMPT,
    dollars,
  });
  const { dollars: _dropped, ...noDollars } = TYPED_PROMPT;

  expect(toPrompts([withDollars(0)])).toEqual([withDollars(0)]);
  expect(toPrompts([withDollars(-0.01)])).toEqual([]);
  expect(toPrompts([withDollars(Number.NaN)])).toEqual([]);
  expect(toPrompts([withDollars("0.25")])).toEqual([]);
  expect(toPrompts([noDollars])).toEqual([]);
});

test("a prompt needs a text, and only the broken prompts of a log are dropped", () => {
  const noText = {
    ...TYPED_PROMPT,
    text: 7,
  };
  const zeroRequests = {
    ...TYPED_PROMPT,
    requests: 0,
  };
  const nextPrompt = {
    ...TYPED_PROMPT,
    text: "Now update the README",
  };

  expect(toPrompts([TYPED_PROMPT, noText, zeroRequests, "a prompt", null, nextPrompt])).toEqual([
    TYPED_PROMPT,
    nextPrompt,
  ]);
});

test("compacted sizes that are not an object, or have a field missing or below zero, are no sizes", () => {
  const zeroSizes = {
    contextTokens: 0,
    writtenTokens: 0,
  };

  expect(toCompactedSizes(SIZES)).toEqual(SIZES);
  expect(toCompactedSizes(zeroSizes)).toEqual(zeroSizes);
  expect(toCompactedSizes({ contextTokens: 100000 })).toBeNull();
  expect(toCompactedSizes({ ...SIZES, writtenTokens: -1 })).toBeNull();
  expect(toCompactedSizes({ ...SIZES, contextTokens: -1 })).toBeNull();
  expect(toCompactedSizes({ ...SIZES, contextTokens: "100000" })).toBeNull();
  expect(toCompactedSizes({ ...SIZES, contextTokens: Number.NaN })).toBeNull();
  expect(toCompactedSizes("100000")).toBeNull();
  expect(toCompactedSizes([SIZES])).toBeNull();
  expect(toCompactedSizes(null)).toBeNull();
  expect(toCompactedSizes(undefined)).toBeNull();
});

test("a kept cache reading comes back equal when each field has its shape", () => {
  const fiveMinutesCold = {
    lifetime: CACHE_LIFETIMES.FIVE_MINUTES,
    expiresAt: null,
    isWarm: false,
  };

  expect(toKeptCache(CACHE)).toEqual(CACHE);
  expect(toKeptCache(fiveMinutesCold)).toEqual(fiveMinutesCold);
  expect(toKeptCache({ ...CACHE, expiresAt: 0 })).toEqual({ ...CACHE, expiresAt: 0 });
});

test("a kept cache reading with a field of another shape is no reading", () => {
  const { expiresAt: _dropped, ...noExpiry } = CACHE;

  expect(toKeptCache({ ...CACHE, expiresAt: -1 })).toBeNull();
  expect(toKeptCache({ ...CACHE, expiresAt: Number.NaN })).toBeNull();
  expect(toKeptCache({ ...CACHE, expiresAt: "5000000000" })).toBeNull();
  expect(toKeptCache(noExpiry)).toBeNull();
  expect(toKeptCache({ ...CACHE, lifetime: "2h" })).toBeNull();
  expect(toKeptCache({ ...CACHE, lifetime: 3600000 })).toBeNull();
  expect(toKeptCache({ ...CACHE, isWarm: "true" })).toBeNull();
  expect(toKeptCache({ ...CACHE, isWarm: 1 })).toBeNull();
  expect(toKeptCache([CACHE])).toBeNull();
  expect(toKeptCache("1h")).toBeNull();
  expect(toKeptCache(null)).toBeNull();
  expect(toKeptCache(undefined)).toBeNull();
});

test("kept dollars come back when they are a finite number of zero or more, else they are zero", () => {
  expect(toKeptDollars(0.6)).toBe(0.6);
  expect(toKeptDollars(0)).toBe(0);
  expect(toKeptDollars(-0.000001)).toBe(0);
  expect(toKeptDollars(Number.NaN)).toBe(0);
  expect(toKeptDollars(Number.POSITIVE_INFINITY)).toBe(0);
  expect(toKeptDollars("0.6")).toBe(0);
  expect(toKeptDollars(null)).toBe(0);
  expect(toKeptDollars(undefined)).toBe(0);
});

test("a stored recent list that is not a list is an empty list", () => {
  expect(toRecentList(undefined)).toEqual([]);
  expect(toRecentList(null)).toEqual([]);
  expect(toRecentList("3,4")).toEqual([]);
  expect(toRecentList({ 0: 3 })).toEqual([]);
});

test("a stored recent list keeps only its finite entries of zero or more", () => {
  expect(toRecentList([3, 0, -0.000001, Number.NaN, Number.POSITIVE_INFINITY, "4", null, 4])).toEqual([3, 0, 4]);
});

test("a stored recent list longer than twenty keeps its last twenty entries", () => {
  const counts = Array.from({ length: 25 }, (_, index) => index + 1);

  expect(toRecentList(counts)).toEqual(counts.slice(5));
});

test("stored settings that are not a record give the defaults", () => {
  const defaults = {
    mode: null,
    isIdleCompactOn: false,
  };

  expect(toSettings(undefined)).toEqual(defaults);
  expect(toSettings(null)).toEqual(defaults);
  expect(toSettings([true])).toEqual(defaults);
  expect(toSettings("ask")).toEqual(defaults);
  expect(toSettings({})).toEqual(defaults);
});

test("stored settings are read field by field, so a value of the last build keeps its idle switch", () => {
  expect(toSettings({ isIdleCompactOn: true })).toEqual({
    mode: null,
    isIdleCompactOn: true,
  });
  expect(toSettings({ mode: "ask" })).toEqual({
    mode: "ask",
    isIdleCompactOn: false,
  });
});

test("a stored idle switch that is not yes or no reads as off", () => {
  expect(toSettings({ mode: "auto", isIdleCompactOn: "true" })).toEqual({
    mode: "auto",
    isIdleCompactOn: false,
  });
  expect(toSettings({ mode: "auto", isIdleCompactOn: 1 })).toEqual({
    mode: "auto",
    isIdleCompactOn: false,
  });
});

test("a stored mode that is not one of the three reads as no choice", () => {
  const modeOf = (mode: unknown) => toSettings({ mode, isIdleCompactOn: true }).mode;

  expect(modeOf("sometimes")).toBeNull();
  expect(modeOf("Ask")).toBeNull();
  expect(modeOf(7)).toBeNull();
  expect(modeOf(null)).toBeNull();
  expect(modeOf(undefined)).toBeNull();
});

test("stored settings with both fields keep both", () => {
  expect(toSettings({ mode: "off", isIdleCompactOn: true })).toEqual({
    mode: "off",
    isIdleCompactOn: true,
  });
  expect(toSettings({ mode: "ask", isIdleCompactOn: false })).toEqual({
    mode: "ask",
    isIdleCompactOn: false,
  });
  expect(toSettings({ mode: "auto", isIdleCompactOn: true })).toEqual({
    mode: "auto",
    isIdleCompactOn: true,
  });
});
