import { expect, test } from "claude-code/testing";

import { CHECKS_KEPT, EMPTY_TRACKING } from "../../constants/check.constants";
import { AGENT_TURN_PREFIXES, EMPTY_PARTS, EMPTY_TURN } from "../../constants/prompt.constants";
import { CACHE_LIFETIMES } from "../../constants/price.constants";
import type { CheckRecord, Tracking } from "../../types/state.types";
import {
  toCompactedSizes,
  toKeptCache,
  toKeptDollars,
  toPrompts,
  toRecentList,
  toSettings,
  toTracking,
  toTurn,
} from "../kept.utils";

const PARTS = {
  cacheRead: 0.16,
  cacheWrite: 0.05,
  output: 0.03,
  input: 0.01,
};
const TYPED_PROMPT = {
  text: "Rename the parser's entry point",
  requests: 3,
  dollars: 0.25,
  parts: PARTS,
};
const OLD_SHAPE_PROMPT = {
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
      parts: EMPTY_PARTS,
    },
    {
      text: AGENT_TURN_PREFIXES[0],
      requests: 2,
      dollars: 0.5,
      parts: null,
    },
  ];

  expect(toPrompts(log)).toEqual(log);
});

test("a prompt kept before its cost had parts is kept with no parts", () => {
  expect(toPrompts([OLD_SHAPE_PROMPT])).toEqual([{
    ...OLD_SHAPE_PROMPT,
    parts: null,
  }]);
});

test("parts of a wrong shape are no parts, and the prompt is still kept", () => {
  const withParts = (parts: unknown) => ({
    ...TYPED_PROMPT,
    parts,
  });
  const noParts = withParts(null);
  const { output: _dropped, ...noOutput } = PARTS;

  expect(toPrompts([withParts("0.25")])).toEqual([noParts]);
  expect(toPrompts([withParts([0.16, 0.05, 0.03, 0.01])])).toEqual([noParts]);
  expect(toPrompts([withParts(noOutput)])).toEqual([noParts]);
  expect(toPrompts([withParts({ ...PARTS, cacheWrite: -0.01 })])).toEqual([noParts]);
  expect(toPrompts([withParts({ ...PARTS, input: Number.NaN })])).toEqual([noParts]);
  expect(toPrompts([withParts({ ...PARTS, cacheRead: Number.POSITIVE_INFINITY })])).toEqual([noParts]);
  expect(toPrompts([withParts({ ...PARTS, output: "0.03" })])).toEqual([noParts]);
});

test("parts with a zero are kept as they are", () => {
  const zeroInput = {
    ...TYPED_PROMPT,
    parts: {
      ...PARTS,
      input: 0,
    },
  };

  expect(toPrompts([zeroInput])).toEqual([zeroInput]);
});

test("a running turn of the old shape keeps its figures with no parts", () => {
  expect(toTurn(OLD_SHAPE_PROMPT)).toEqual({
    ...OLD_SHAPE_PROMPT,
    parts: null,
  });
  expect(toTurn(TYPED_PROMPT)).toEqual(TYPED_PROMPT);
  expect(toTurn(EMPTY_TURN)).toEqual(EMPTY_TURN);
});

test("a running turn may have no request yet, but needs a whole count, dollars and a text", () => {
  const turnWith = (field: string, value: unknown) => ({
    ...TYPED_PROMPT,
    [field]: value,
  });

  expect(toTurn(turnWith("requests", 0))).toEqual(turnWith("requests", 0));
  expect(toTurn(turnWith("requests", "3"))).toEqual(EMPTY_TURN);
  expect(toTurn(turnWith("requests", -1))).toEqual(EMPTY_TURN);
  expect(toTurn(turnWith("requests", 1.5))).toEqual(EMPTY_TURN);
  expect(toTurn(turnWith("dollars", -0.01))).toEqual(EMPTY_TURN);
  expect(toTurn(turnWith("dollars", Number.NaN))).toEqual(EMPTY_TURN);
  expect(toTurn(turnWith("text", 7))).toEqual(EMPTY_TURN);
  expect(toTurn(turnWith("parts", { ...PARTS, input: -1 }))).toEqual(turnWith("parts", null));
  expect(toTurn(undefined)).toEqual(EMPTY_TURN);
  expect(toTurn(null)).toEqual(EMPTY_TURN);
  expect(toTurn([TYPED_PROMPT])).toEqual(EMPTY_TURN);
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

const CHECK: CheckRecord = {
  waitMs: 1400,
  estimateWaitMs: 800,
  estimate: 5,
  actualRequests: 8,
};
const TRACKING: Tracking = {
  checks: [
    CHECK,
    {
      waitMs: 2000,
      estimateWaitMs: null,
      estimate: null,
      actualRequests: null,
    },
  ],
  checkCount: 12,
  checkDollars: 0.11,
  compactionCount: 2,
  compactionDollars: 3.1,
  avoidedDollars: 5.2,
  savingFromTokens: 400000,
  savingCacheExpiresAt: 3601000,
};

test("a valid kept tracking comes back equal, also with no size to save from", () => {
  expect(toTracking(TRACKING)).toEqual(TRACKING);
  expect(toTracking({
    ...TRACKING,
    savingFromTokens: null,
  })).toEqual({
    ...TRACKING,
    savingFromTokens: null,
  });
});

test("a kept tracking that is not a record is the empty tracking", () => {
  expect(toTracking(undefined)).toEqual(EMPTY_TRACKING);
  expect(toTracking(null)).toEqual(EMPTY_TRACKING);
  expect(toTracking([TRACKING])).toEqual(EMPTY_TRACKING);
  expect(toTracking("tracking")).toEqual(EMPTY_TRACKING);
});

test("a kept tracking with one wrong figure is the empty tracking", () => {
  const withField = (field: keyof Tracking, value: unknown) => ({
    ...TRACKING,
    [field]: value,
  });

  expect(toTracking(withField("checkDollars", -0.01))).toEqual(EMPTY_TRACKING);
  expect(toTracking(withField("compactionDollars", Number.NaN))).toEqual(EMPTY_TRACKING);
  expect(toTracking(withField("avoidedDollars", "5.20"))).toEqual(EMPTY_TRACKING);
  expect(toTracking(withField("checkCount", "12"))).toEqual(EMPTY_TRACKING);
  expect(toTracking(withField("checkCount", 1.5))).toEqual(EMPTY_TRACKING);
  expect(toTracking(withField("compactionCount", -1))).toEqual(EMPTY_TRACKING);
  expect(toTracking(withField("savingFromTokens", -1))).toEqual(EMPTY_TRACKING);
  expect(toTracking(withField("savingFromTokens", undefined))).toEqual(EMPTY_TRACKING);
  expect(toTracking(withField("checkCount", 0))).toEqual({
    ...TRACKING,
    checkCount: 0,
  });
});

test("a kept cache expiry that is missing or wrong is read as none, and the rest of the tracking stays", () => {
  const withExpiry = (savingCacheExpiresAt: unknown) => ({
    ...TRACKING,
    savingCacheExpiresAt,
  });
  const withNoExpiry = withExpiry(null);

  expect(toTracking(withExpiry(undefined))).toEqual(withNoExpiry);
  expect(toTracking(withExpiry("3601000"))).toEqual(withNoExpiry);
  expect(toTracking(withExpiry(-1))).toEqual(withNoExpiry);
  expect(toTracking(withNoExpiry)).toEqual(withNoExpiry);
});

test("a kept check with a wrong field is left out, and a list that is not a list is empty", () => {
  const withCheckField = (field: keyof CheckRecord, value: unknown) => ({
    ...TRACKING,
    checks: [
      CHECK,
      {
        ...CHECK,
        [field]: value,
      },
    ],
  });
  const keptChecksOf = (kept: unknown) => toTracking(kept).checks;

  expect(keptChecksOf(withCheckField("waitMs", -1))).toEqual([CHECK]);
  expect(keptChecksOf(withCheckField("waitMs", "1400"))).toEqual([CHECK]);
  expect(keptChecksOf(withCheckField("estimateWaitMs", -1))).toEqual([CHECK]);
  expect(keptChecksOf(withCheckField("estimate", 0))).toEqual([CHECK]);
  expect(keptChecksOf(withCheckField("estimate", 2.5))).toEqual([CHECK]);
  expect(keptChecksOf(withCheckField("actualRequests", "8"))).toEqual([CHECK]);
  expect(keptChecksOf(withCheckField("actualRequests", undefined))).toEqual([CHECK]);
  expect(keptChecksOf({
    ...TRACKING,
    checks: [CHECK, "a check"],
  })).toEqual([CHECK]);
  expect(keptChecksOf({
    ...TRACKING,
    checks: { 0: CHECK },
  })).toEqual([]);
});

test("a kept list of more than 50 checks keeps its last 50", () => {
  const checks = Array.from({ length: CHECKS_KEPT + 3 }, (_, index) => ({
    ...CHECK,
    waitMs: index,
  }));
  const kept = toTracking({
    ...TRACKING,
    checks,
  }).checks;

  expect(kept).toHaveLength(CHECKS_KEPT);
  expect(kept[0]?.waitMs).toBe(3);
});
