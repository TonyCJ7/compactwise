import type { ModelUsage } from "claude-code";
import { expect, test } from "claude-code/testing";

import { CACHE_LIFETIMES, MODEL_PRICES_PER_MILLION } from "../../constants/price.constants";
import type { CostParts, ModelPrice } from "../../types/state.types";
import { expectDollars } from "../money.test.utils";
import {
  addParts,
  findPrice,
  partsDollars,
  readDollars,
  readExtraPrices,
  usageDollars,
  usageParts,
  writeDollars,
} from "../price.utils";

const FABLE: ModelPrice = {
  input: 8,
  output: 40,
  cacheRead: 0.2,
};
const NO_EXTRA = {};
const SMALL_PROMPT = 1;
const REQUEST_USAGE: ModelUsage = {
  input_tokens: 1000,
  cache_read_input_tokens: 400000,
  cache_creation_input_tokens: 2000,
  output_tokens: 500,
};

test("a model is priced by the longest listed name its id contains", () => {
  expect(findPrice("claude-opus-5-5[1m]", SMALL_PROMPT, NO_EXTRA)).toEqual({ input: 4, output: 20, cacheRead: 0.2 });
  expect(findPrice("claude-opus-5-5", SMALL_PROMPT, NO_EXTRA)?.input).toBe(4);
  expect(findPrice("claude-opus-5", SMALL_PROMPT, NO_EXTRA)?.input).toBe(5);
  expect(findPrice("us.anthropic.claude-sonnet-5-5-v1:0", SMALL_PROMPT, NO_EXTRA)?.cacheRead).toBe(0.1);
  expect(findPrice("claude-fable-5-2", SMALL_PROMPT, NO_EXTRA)).toEqual(FABLE);
});

test("a version the table does not list has no price, and a dated id keeps its model's price", () => {
  expect(findPrice("claude-fable-5-3", SMALL_PROMPT, NO_EXTRA)).toBeUndefined();
  expect(findPrice("claude-fable-5-12", SMALL_PROMPT, NO_EXTRA)).toBeUndefined();
  expect(findPrice("claude-fable-5-123", SMALL_PROMPT, NO_EXTRA)).toEqual(MODEL_PRICES_PER_MILLION["claude-fable-5"]);
  expect(findPrice("claude-fable-5-20260101", SMALL_PROMPT, NO_EXTRA)).toEqual(
    MODEL_PRICES_PER_MILLION["claude-fable-5"],
  );
  expect(findPrice("claude-haiku-4-5-20251001", SMALL_PROMPT, NO_EXTRA)).toEqual(
    MODEL_PRICES_PER_MILLION["claude-haiku-4-5"],
  );
  expect(findPrice("claude-opus-5-5@20260101", SMALL_PROMPT, NO_EXTRA)?.input).toBe(4);
});

test("an extra entry prices a version the table does not list", () => {
  const extra = readExtraPrices("claude-fable-5-3=6/30/0.6");

  expect(findPrice("claude-fable-5-3", SMALL_PROMPT, extra.prices)).toEqual({ input: 6, output: 30, cacheRead: 0.6 });
});

test("a model of null or a model with no listed price has no price", () => {
  expect(findPrice(null, SMALL_PROMPT, NO_EXTRA)).toBeUndefined();
  expect(findPrice("made-up-model-9", SMALL_PROMPT, NO_EXTRA)).toBeUndefined();
});

test("Claude Haiku 5.5 takes its higher price only above a 100K prompt", () => {
  const smallPrice = {
    input: 0.1,
    output: 0.5,
    cacheRead: 0.01,
  };

  expect(findPrice("claude-haiku-5-5", 99999, NO_EXTRA)).toEqual(smallPrice);
  expect(findPrice("claude-haiku-5-5", 100000, NO_EXTRA)).toEqual(smallPrice);
  expect(findPrice("claude-haiku-5-5", 100001, NO_EXTRA)).toEqual({ input: 0.5, output: 2.5, cacheRead: 0.05 });
  expect(findPrice("claude-opus-5-5", 100001, NO_EXTRA)?.input).toBe(4);
});

test("an extra entry replaces a listed price, the large prompt price too, and prices a new model", () => {
  const extra = readExtraPrices("claude-fable-5-2=1/2/0.5, claude-haiku-5-5=3/6/0.3\nmade-up-model=7/9/0.7");

  expect(findPrice("claude-fable-5-2", SMALL_PROMPT, extra.prices)).toEqual({ input: 1, output: 2, cacheRead: 0.5 });
  expect(findPrice("claude-haiku-5-5", 100001, extra.prices)?.input).toBe(3);
  expect(findPrice("made-up-model[1m]", SMALL_PROMPT, extra.prices)?.input).toBe(7);
  expect(findPrice("made-up-model-2", SMALL_PROMPT, extra.prices)).toBeUndefined();
  expect(extra.unread).toEqual([]);
});

test("the extra prices option keeps the entries it can read and names the others", () => {
  const extra = readExtraPrices("a=1/2/0.1, bad, b=3/4");

  expect(extra.prices).toEqual({ a: { input: 1, output: 2, cacheRead: 0.1 } });
  expect(extra.unread).toEqual(["bad", "b=3/4"]);
});

test("each part of an entry is read at the edge of what the pattern allows", () => {
  const extra = readExtraPrices("spaced = 0.5/1/1, bare=.5/1/1, dot=1./2/3, negative=-1/2/3, long=1/2/3/4, =1/2/3");

  expect(extra.prices).toEqual({ spaced: { input: 0.5, output: 1, cacheRead: 1 } });
  expect(extra.unread).toEqual(["bare=.5/1/1", "dot=1./2/3", "negative=-1/2/3", "long=1/2/3/4", "=1/2/3"]);
});

test("entries are separated by commas or line breaks, and the same model twice keeps the last", () => {
  const extra = readExtraPrices("one=1/2/3\ntwo=4/5/6,one=7/8/9\n\n , ");

  expect(extra.prices).toEqual({
    one: { input: 7, output: 8, cacheRead: 9 },
    two: { input: 4, output: 5, cacheRead: 6 },
  });
  expect(extra.unread).toEqual([]);
});

test("an option value that is not a string, empty or spaces only gives no extra prices", () => {
  for (const unset of [undefined, null, 5, {}, "", "   ", "\n"]) {
    expect(readExtraPrices(unset)).toEqual({ prices: {}, unread: [] });
  }
});

test("reading and writing the context is priced per million tokens", () => {
  expectDollars(readDollars(400000, FABLE), 0.08);
  expectDollars(writeDollars(400000, FABLE, CACHE_LIFETIMES.ONE_HOUR), 6.4);
  expectDollars(writeDollars(400000, FABLE, CACHE_LIFETIMES.FIVE_MINUTES), 4);
});

test("a request is priced by each kind of token it used", () => {
  expectDollars(usageDollars(REQUEST_USAGE, FABLE, CACHE_LIFETIMES.ONE_HOUR), 0.008 + 0.08 + 0.032 + 0.02);
});

test("a request's cost is split into its four parts, and its total is their sum", () => {
  const parts = usageParts(REQUEST_USAGE, FABLE, CACHE_LIFETIMES.ONE_HOUR);

  expectDollars(parts.cacheRead, 0.08);
  expectDollars(parts.cacheWrite, 0.032);
  expectDollars(parts.output, 0.02);
  expectDollars(parts.input, 0.008);
  expectDollars(partsDollars(parts), 0.14);
  expect(usageDollars(REQUEST_USAGE, FABLE, CACHE_LIFETIMES.ONE_HOUR)).toBe(partsDollars(parts));
});

test("a cache write on the five-minute cache is its own part at its own price", () => {
  expectDollars(usageParts(REQUEST_USAGE, FABLE, CACHE_LIFETIMES.FIVE_MINUTES).cacheWrite, 0.02);
});

const FIRST_PARTS: CostParts = {
  cacheRead: 0.08,
  cacheWrite: 0.032,
  output: 0.02,
  input: 0.008,
};
const SECOND_PARTS: CostParts = {
  cacheRead: 0.02,
  cacheWrite: 0,
  output: 0.04,
  input: 0.001,
};

test("two sets of parts add up part by part", () => {
  const sum = addParts(FIRST_PARTS, SECOND_PARTS);

  expectDollars(sum?.cacheRead ?? Number.NaN, 0.1);
  expectDollars(sum?.cacheWrite ?? Number.NaN, 0.032);
  expectDollars(sum?.output ?? Number.NaN, 0.06);
  expectDollars(sum?.input ?? Number.NaN, 0.009);
});

test("a sum with an unknown set of parts has no parts", () => {
  expect(addParts(null, SECOND_PARTS)).toBeNull();
  expect(addParts(FIRST_PARTS, null)).toBeNull();
  expect(addParts(null, null)).toBeNull();
});
