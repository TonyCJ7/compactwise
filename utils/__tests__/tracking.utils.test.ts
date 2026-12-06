import { expect, test } from "claude-code/testing";

import { MINUTE_MS } from "../../constants/cache.constants";
import { CHECKS_KEPT, EMPTY_TRACKING } from "../../constants/check.constants";
import { COMPACT_KINDS } from "../../constants/compact.constants";
import { CACHE_LIFETIMES } from "../../constants/price.constants";
import type { CacheReading, CheckRecord, MayBeNull, ModelPrice, Tracking } from "../../types/state.types";
import { expectDollars } from "../money.test.utils";
import { findPrice, readDollars } from "../price.utils";
import {
  addAvoided,
  addCheck,
  addCheckDollars,
  addCompaction,
  addCompactionDollars,
  estimateError,
  hasOpenCheck,
  isEstimateSlow,
  isReturnCold,
  netSavedDollars,
  savingExpiryOf,
  setActualRequests,
  stopSaving,
  typicalWaitMs,
} from "../tracking.utils";

const COMPACT_DOLLARS = 1.68;
const SIZE_BEFORE = 400000;
const SIZE_AFTER = 100000;
const CACHE_EXPIRES_AT = 3601000;

const priceOf = (tokens: number): ModelPrice => {
  const price = findPrice("claude-fable-5-2", tokens, {});

  if (price === undefined) {
    throw new Error("the test model has no price");
  }

  return price;
};

const checkOf = (change: Partial<CheckRecord> = {}): CheckRecord => ({
  waitMs: 1000,
  estimateWaitMs: null,
  estimate: null,
  actualRequests: null,
  ...change,
});

const checksWaiting = (waits: number[]): CheckRecord[] => {
  return waits.map((waitMs) => checkOf({ waitMs }));
};

const checksEstimatingIn = (estimateWaits: number[]): CheckRecord[] => {
  return estimateWaits.map((estimateWaitMs) => checkOf({ estimateWaitMs }));
};

const SLOW_MS = 3000;
const FAST_MS = 800;

const checksWithoutEstimate = (count: number): CheckRecord[] => {
  return Array.from({ length: count }, () => checkOf());
};

const afterRequests = (count: number): Tracking => {
  const avoided = readDollars(SIZE_BEFORE, priceOf(SIZE_BEFORE)) - readDollars(SIZE_AFTER, priceOf(SIZE_AFTER));
  let tracking = addCompaction(EMPTY_TRACKING, COMPACT_DOLLARS, SIZE_BEFORE, null);

  for (let index = 0; index < count; index += 1) {
    tracking = addAvoided(tracking, avoided);
  }

  return tracking;
};

test("a compaction of $1.68 at 400K, then ten requests at 100K, avoid $0.60 and net -$1.08", () => {
  const tracking = afterRequests(10);

  expectDollars(tracking.avoidedDollars, 0.6);
  expectDollars(netSavedDollars(tracking), -1.08);
  expect(tracking.compactionCount).toBe(1);
  expect(tracking.savingFromTokens).toBe(SIZE_BEFORE);
});

test("forty requests after the same compaction net $0.72", () => {
  expectDollars(netSavedDollars(afterRequests(40)), 0.72);
});

test("the checks' dollars are taken off the net saved", () => {
  const tracking = addCheckDollars(addCheckDollars(afterRequests(40), 0.05), 0.07);

  expectDollars(tracking.checkDollars, 0.12);
  expectDollars(netSavedDollars(tracking), 0.6);
});

test("the first request's cache write is added to the compactions' dollars", () => {
  const tracking = addCompactionDollars(addCompaction(EMPTY_TRACKING, 0.48, SIZE_BEFORE, null), 1.2);

  expectDollars(tracking.compactionDollars, COMPACT_DOLLARS);
  expect(tracking.compactionCount).toBe(1);
});

test("a second compaction counts on, and saves from its own size before", () => {
  const tracking = addCompaction(addCompaction(EMPTY_TRACKING, 1, SIZE_BEFORE, null), 0.5, 300000, null);

  expect(tracking.compactionCount).toBe(2);
  expectDollars(tracking.compactionDollars, 1.5);
  expect(tracking.savingFromTokens).toBe(300000);
});

test("a compaction that is not the mod's stops the counting and keeps the figures", () => {
  const tracking = stopSaving(afterRequests(10));

  expect(tracking.savingFromTokens).toBeNull();
  expectDollars(tracking.avoidedDollars, 0.6);
  expect(tracking.compactionCount).toBe(1);
});

test("a compaction keeps when the old chat's cache expires, and the next compaction replaces it", () => {
  const first = addCompaction(EMPTY_TRACKING, 1, SIZE_BEFORE, CACHE_EXPIRES_AT);

  expect(first.savingCacheExpiresAt).toBe(CACHE_EXPIRES_AT);
  expect(addCompaction(first, 1, SIZE_BEFORE, null).savingCacheExpiresAt).toBeNull();
});

test("a compaction that is not the mod's clears the expiry with the size to save from", () => {
  const tracking = stopSaving(addCompaction(EMPTY_TRACKING, 1, SIZE_BEFORE, CACHE_EXPIRES_AT));

  expect(tracking.savingCacheExpiresAt).toBeNull();
  expect(tracking.savingFromTokens).toBeNull();
});

test("a return is cold from the moment the old chat's cache expires, and never with no expiry", () => {
  const tracking = addCompaction(EMPTY_TRACKING, 1, SIZE_BEFORE, CACHE_EXPIRES_AT);

  expect(isReturnCold(tracking, CACHE_EXPIRES_AT - 1)).toBe(false);
  expect(isReturnCold(tracking, CACHE_EXPIRES_AT)).toBe(true);
  expect(isReturnCold(tracking, CACHE_EXPIRES_AT + 120 * MINUTE_MS)).toBe(true);
  expect(isReturnCold(addCompaction(EMPTY_TRACKING, 1, SIZE_BEFORE, null), CACHE_EXPIRES_AT)).toBe(false);
});

const cacheExpiringAt = (expiresAt: MayBeNull<number>): CacheReading => ({
  lifetime: CACHE_LIFETIMES.ONE_HOUR,
  expiresAt,
  isWarm: true,
});

test("a compact before a prompt on a cache still warm when it starts spares no rewrite", () => {
  const cache = cacheExpiringAt(CACHE_EXPIRES_AT);

  expect(savingExpiryOf(COMPACT_KINDS.BEFORE_PROMPT, cache, CACHE_EXPIRES_AT - 1)).toBeNull();
  expect(savingExpiryOf(COMPACT_KINDS.BEFORE_PROMPT, cache, CACHE_EXPIRES_AT)).toBe(CACHE_EXPIRES_AT);
  expect(savingExpiryOf(COMPACT_KINDS.BEFORE_PROMPT, cache, CACHE_EXPIRES_AT + MINUTE_MS)).toBe(CACHE_EXPIRES_AT);
});

test("an idle compact and \"Compact now\" keep the expiry of a warm cache, and no expiry known gives none", () => {
  const cache = cacheExpiringAt(CACHE_EXPIRES_AT);
  const warmAt = CACHE_EXPIRES_AT - MINUTE_MS;

  expect(savingExpiryOf(COMPACT_KINDS.IDLE, cache, warmAt)).toBe(CACHE_EXPIRES_AT);
  expect(savingExpiryOf(COMPACT_KINDS.NOW, cache, warmAt)).toBe(CACHE_EXPIRES_AT);
  expect(savingExpiryOf(COMPACT_KINDS.IDLE, null, warmAt)).toBeNull();
  expect(savingExpiryOf(COMPACT_KINDS.IDLE, cacheExpiringAt(null), warmAt)).toBeNull();
  expect(savingExpiryOf(COMPACT_KINDS.BEFORE_PROMPT, null, CACHE_EXPIRES_AT)).toBeNull();
  expect(savingExpiryOf(COMPACT_KINDS.BEFORE_PROMPT, cacheExpiringAt(null), CACHE_EXPIRES_AT)).toBeNull();
});

test("the typical wait is the median wait: of 1, 2 and 9 seconds it is 2, of 1 and 3 it is 2", () => {
  expect(typicalWaitMs(checksWaiting([1000, 9000, 2000]))).toBe(2000);
  expect(typicalWaitMs(checksWaiting([3000, 1000]))).toBe(2000);
  expect(typicalWaitMs(checksWaiting([1400]))).toBe(1400);
  expect(typicalWaitMs([])).toBeNull();
});

test("the estimate is slow from five estimates whose median wait reaches its 3-second limit", () => {
  expect(isEstimateSlow(checksEstimatingIn([3000, 3000, 3000, 3000]))).toBe(false);
  expect(isEstimateSlow(checksEstimatingIn([3000, 3000, 3000, 3000, 3000]))).toBe(true);
  expect(isEstimateSlow(checksEstimatingIn([2999, 2999, 2999, 2999, 2999]))).toBe(false);
  expect(isEstimateSlow(checksEstimatingIn([100, 100, 3000, 3000, 3000]))).toBe(true);
  expect(isEstimateSlow(checksEstimatingIn([100, 100, 100, 3000, 3000]))).toBe(false);
  expect(isEstimateSlow([...checksEstimatingIn([3000, 3000, 3000, 3000]), checkOf(), checkOf()])).toBe(false);
  expect(isEstimateSlow([])).toBe(false);
});

test("five slow estimates are tried again after five checks without one", () => {
  const slow = checksEstimatingIn(Array(5).fill(SLOW_MS));

  expect(isEstimateSlow([...slow, ...checksWithoutEstimate(4)])).toBe(true);
  expect(isEstimateSlow([...slow, ...checksWithoutEstimate(5)])).toBe(false);
});

test("a fast answer on the retry turns the estimate back on", () => {
  const history = [
    ...checksEstimatingIn(Array(5).fill(SLOW_MS)),
    ...checksWithoutEstimate(5),
    ...checksEstimatingIn([FAST_MS]),
  ];

  expect(isEstimateSlow(history)).toBe(false);
});

test("a slow answer on the retry keeps the estimate off for five more checks", () => {
  const history = [
    ...checksEstimatingIn(Array(5).fill(SLOW_MS)),
    ...checksWithoutEstimate(5),
    ...checksEstimatingIn([SLOW_MS]),
  ];

  expect(isEstimateSlow(history)).toBe(true);
  expect(isEstimateSlow([...history, ...checksWithoutEstimate(4)])).toBe(true);
  expect(isEstimateSlow([...history, ...checksWithoutEstimate(5)])).toBe(false);
});

test("one fast estimate followed by four slow ones is still slow", () => {
  expect(isEstimateSlow(checksEstimatingIn([FAST_MS, SLOW_MS, SLOW_MS, SLOW_MS, SLOW_MS]))).toBe(true);
});

test("estimates 5 and 10 against 8 and 9 requests are off by 2 on average", () => {
  const checks = [
    checkOf({
      estimate: 5,
      actualRequests: 8,
    }),
    checkOf({
      estimate: 10,
      actualRequests: 9,
    }),
    checkOf({ estimate: 4 }),
    checkOf({ actualRequests: 30 }),
  ];

  expect(estimateError(checks)).toBe(2);
});

test("the estimate error is rounded to a whole number, and is null with no check that has both figures", () => {
  const checks = [
    checkOf({
      estimate: 5,
      actualRequests: 8,
    }),
    checkOf({
      estimate: 6,
      actualRequests: 6,
    }),
  ];

  expect(estimateError(checks)).toBe(2);
  expect(estimateError([checkOf({ estimate: 4 })])).toBeNull();
  expect(estimateError([])).toBeNull();
});

test("a 51st check drops the oldest from the list, and the count reads 51", () => {
  let tracking = EMPTY_TRACKING;

  for (let index = 0; index <= CHECKS_KEPT; index += 1) {
    tracking = addCheck(tracking, checkOf({ waitMs: index }));
  }

  expect(tracking.checkCount).toBe(CHECKS_KEPT + 1);
  expect(tracking.checks).toHaveLength(CHECKS_KEPT);
  expect(tracking.checks[0]?.waitMs).toBe(1);
  expect(tracking.checks.at(-1)?.waitMs).toBe(CHECKS_KEPT);
});

test("the requests of a turn go to the newest check that has none, and nowhere when none is open", () => {
  const tracking = {
    ...EMPTY_TRACKING,
    checks: [
      checkOf({ waitMs: 1 }),
      checkOf({ waitMs: 2 }),
      checkOf({
        waitMs: 3,
        actualRequests: 4,
      }),
    ],
  };
  const filled = setActualRequests(tracking, 7);

  expect(filled.checks.map((check) => check.actualRequests)).toEqual([null, 7, 4]);
  expect(hasOpenCheck(tracking)).toBe(true);
  expect(hasOpenCheck(setActualRequests(filled, 2))).toBe(false);
  expect(setActualRequests(setActualRequests(filled, 2), 5).checks.map((check) => check.actualRequests)).toEqual([
    2,
    7,
    4,
  ]);
  expect(hasOpenCheck(EMPTY_TRACKING)).toBe(false);
});
