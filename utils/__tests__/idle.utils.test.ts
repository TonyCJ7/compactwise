import { expect, test } from "claude-code/testing";

import { LIFETIME_MS, MINUTE_MS } from "../../constants/cache.constants";
import { CHECK_STATUSES } from "../../constants/check.constants";
import { IDLE_LEAD_MS } from "../../constants/idle.constants";
import { CACHE_LIFETIMES } from "../../constants/price.constants";
import type { Snapshot } from "../../types/snapshot.types";
import type { CacheReading } from "../../types/state.types";
import { idleDelayMs, shouldIdleCompact, usualCompactedSize } from "../idle.utils";
import { snapshotAt } from "../snapshot.test.utils";

const NOW = 5000000;
const AFTER_COMPACT = {
  contextTokens: 100000,
  writtenTokens: 75000,
};

const warmCacheFor = (timeLeftMs: number): CacheReading => ({
  lifetime: CACHE_LIFETIMES.ONE_HOUR,
  expiresAt: NOW + timeLeftMs,
  isWarm: true,
});

const idleChatAt = (tokens: number, change: Partial<Snapshot> = {}): Snapshot => {
  return snapshotAt(tokens, {
    cache: warmCacheFor(2 * MINUTE_MS),
    compactedSizes: AFTER_COMPACT,
    recentCompactedSizes: [AFTER_COMPACT.contextTokens],
    ...change,
  });
};

test("the spec's example: at 120K a compact costs more than the rebuild, at 150K and 400K it costs less", () => {
  expect(shouldIdleCompact(idleChatAt(120000), NOW)).toBe(false);
  expect(shouldIdleCompact(idleChatAt(150000), NOW)).toBe(true);
  expect(shouldIdleCompact(idleChatAt(400000), NOW)).toBe(true);
});

test("the two costs meet between 126,582 and 126,583 tokens", () => {
  expect(shouldIdleCompact(idleChatAt(126582), NOW)).toBe(false);
  expect(shouldIdleCompact(idleChatAt(126583), NOW)).toBe(true);
});

test("a running turn, a compaction or a precompute since the last request, or a compact of the mod give false", () => {
  expect(shouldIdleCompact(idleChatAt(400000, { isTurnRunning: true }), NOW)).toBe(false);
  expect(shouldIdleCompact(idleChatAt(400000, { isAwaitingCompactedSize: true }), NOW)).toBe(false);
  expect(shouldIdleCompact(idleChatAt(400000, { isPrecomputedSinceRequest: true }), NOW)).toBe(false);
  expect(shouldIdleCompact(idleChatAt(400000, { isCompacting: true }), NOW)).toBe(false);
});

test("a prompt being checked, asked about or compacted for gives false", () => {
  expect(shouldIdleCompact(idleChatAt(400000, { checkStatus: CHECK_STATUSES.IDLE }), NOW)).toBe(true);
  expect(shouldIdleCompact(idleChatAt(400000, { checkStatus: CHECK_STATUSES.CHECKING }), NOW)).toBe(false);
  expect(shouldIdleCompact(idleChatAt(400000, { checkStatus: CHECK_STATUSES.ASKING }), NOW)).toBe(false);
  expect(shouldIdleCompact(idleChatAt(400000, { checkStatus: CHECK_STATUSES.COMPACTING }), NOW)).toBe(false);
});

test("exactly 30 seconds left gives true, 29,999 ms gives false", () => {
  expect(shouldIdleCompact(idleChatAt(400000, { cache: warmCacheFor(30000) }), NOW)).toBe(true);
  expect(shouldIdleCompact(idleChatAt(400000, { cache: warmCacheFor(29999) }), NOW)).toBe(false);
});

test("a cold cache, no cache reading, or a reading not measured in this process gives false", () => {
  const coldCache = {
    ...warmCacheFor(2 * MINUTE_MS),
    isWarm: false,
  };
  const noExpiry = {
    ...warmCacheFor(2 * MINUTE_MS),
    expiresAt: null,
  };

  expect(shouldIdleCompact(idleChatAt(400000, { cache: coldCache }), NOW)).toBe(false);
  expect(shouldIdleCompact(idleChatAt(400000, { cache: noExpiry }), NOW)).toBe(false);
  expect(shouldIdleCompact(idleChatAt(400000, { cache: null }), NOW)).toBe(false);
  expect(shouldIdleCompact(idleChatAt(400000, { isCacheMeasured: false }), NOW)).toBe(false);
});

test("an estimated size gives false", () => {
  const estimated = idleChatAt(400000);

  estimated.context = {
    ...estimated.context,
    isEstimated: true,
  };

  expect(shouldIdleCompact(estimated, NOW)).toBe(false);
});

test("a model with no price gives false", () => {
  expect(shouldIdleCompact(idleChatAt(400000, { model: "made-up-model" }), NOW)).toBe(false);
  expect(shouldIdleCompact(idleChatAt(400000, { model: null }), NOW)).toBe(false);
});

test("a chat no larger than the usual compacted size gives false, even when the compact would pay", () => {
  const usualSizes = {
    recentCompactedSizes: [390000, 410000],
  };

  expect(shouldIdleCompact(idleChatAt(400000, usualSizes), NOW)).toBe(false);
  expect(shouldIdleCompact(idleChatAt(400001, usualSizes), NOW)).toBe(true);
});

test("with no recent size and no fixed part, there is no usual size and no idle compact", () => {
  const unknownSize = {
    recentCompactedSizes: [],
    fixedPartTokens: null,
  };

  expect(usualCompactedSize(idleChatAt(400000, unknownSize))).toBe(null);
  expect(shouldIdleCompact(idleChatAt(400000, unknownSize), NOW)).toBe(false);
});

test("the usual compacted size is the average of the recent sizes", () => {
  const usual = usualCompactedSize(idleChatAt(100000, { recentCompactedSizes: [90000, 110000] }));

  expect(usual).toBe(100000);
  expect(shouldIdleCompact(idleChatAt(100000, { recentCompactedSizes: [90000, 110000] }), NOW)).toBe(false);
});

test("with no recent size, the usual compacted size is the fixed part plus 55K", () => {
  const noRecentSize = {
    recentCompactedSizes: [],
    fixedPartTokens: 20000,
  };

  expect(usualCompactedSize(idleChatAt(400000, noRecentSize))).toBe(75000);
});

test("the delay is 58 minutes on the one-hour cache and 3 minutes on the five-minute cache, from the request", () => {
  const oneHour = {
    lifetime: CACHE_LIFETIMES.ONE_HOUR,
    expiresAt: NOW + LIFETIME_MS[CACHE_LIFETIMES.ONE_HOUR],
    isWarm: true,
  };
  const fiveMinutes = {
    lifetime: CACHE_LIFETIMES.FIVE_MINUTES,
    expiresAt: NOW + LIFETIME_MS[CACHE_LIFETIMES.FIVE_MINUTES],
    isWarm: true,
  };

  expect(idleDelayMs(oneHour, NOW)).toBe(58 * MINUTE_MS);
  expect(idleDelayMs(fiveMinutes, NOW)).toBe(3 * MINUTE_MS);
});

test("there is no delay with no expiry, and none at or after the moment 2 minutes before it", () => {
  const cache = warmCacheFor(IDLE_LEAD_MS);

  expect(idleDelayMs(null, NOW)).toBe(null);
  expect(idleDelayMs({
    ...cache,
    expiresAt: null,
  }, NOW)).toBe(null);
  expect(idleDelayMs(cache, NOW - 1)).toBe(1);
  expect(idleDelayMs(cache, NOW)).toBe(null);
  expect(idleDelayMs(cache, NOW + 1)).toBe(null);
});
