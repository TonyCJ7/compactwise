import { expect, test } from "claude-code/testing";

import { LEVELS } from "../../constants/view.constants";
import { DAY_MS, LIFETIME_MS, MINUTE_MS } from "../../constants/cache.constants";
import { CACHE_LIFETIMES } from "../../constants/price.constants";
import type { CacheReading, ModelPrice } from "../../types/state.types";
import { cacheNotice, isNearExpiry, lifetimeOf, timeLeftMs, toCacheReading } from "../cache.utils";

const NOW = 5000000000;
const TOKENS = 300000;
const FABLE: ModelPrice = {
  input: 8,
  output: 40,
  cacheRead: 0.2,
};
const REBUILD = "the next prompt rebuilds all 300K, an estimated $4.80 at list price";

const hourCacheEndingAt = (expiresAt: number): CacheReading => {
  return {
    lifetime: CACHE_LIFETIMES.ONE_HOUR,
    expiresAt,
    isWarm: expiresAt > NOW,
  };
};

test("an engine reading becomes the mod's cache reading", () => {
  expect(toCacheReading(undefined)).toBeNull();
  expect(toCacheReading({ isWarm: true, expiresAt: NOW, ttl: CACHE_LIFETIMES.FIVE_MINUTES })).toEqual({
    lifetime: CACHE_LIFETIMES.FIVE_MINUTES,
    expiresAt: NOW,
    isWarm: true,
  });
  expect(toCacheReading({ isWarm: false, ttl: CACHE_LIFETIMES.ONE_HOUR })).toEqual({
    lifetime: CACHE_LIFETIMES.ONE_HOUR,
    expiresAt: null,
    isWarm: false,
  });
});

test("the lifetime is one hour when there is no reading", () => {
  const fiveMinuteCache: CacheReading = {
    lifetime: CACHE_LIFETIMES.FIVE_MINUTES,
    expiresAt: NOW,
    isWarm: true,
  };

  expect(lifetimeOf(null)).toBe(CACHE_LIFETIMES.ONE_HOUR);
  expect(lifetimeOf(fiveMinuteCache)).toBe(CACHE_LIFETIMES.FIVE_MINUTES);
});

test("time left is known only when the cache has an expiry", () => {
  const noExpiry: CacheReading = {
    lifetime: CACHE_LIFETIMES.ONE_HOUR,
    expiresAt: null,
    isWarm: false,
  };

  expect(timeLeftMs(null, NOW)).toBeNull();
  expect(timeLeftMs(noExpiry, NOW)).toBeNull();
  expect(timeLeftMs(hourCacheEndingAt(NOW + 9 * MINUTE_MS), NOW)).toBe(9 * MINUTE_MS);
  expect(timeLeftMs(hourCacheEndingAt(NOW - MINUTE_MS), NOW)).toBe(-MINUTE_MS);
});

test("a cache close to expiry names the minutes left and the cost of the rebuild", () => {
  const nearExpiry = cacheNotice({
    cache: hourCacheEndingAt(NOW + 9 * MINUTE_MS),
    now: NOW,
    tokens: TOKENS,
    price: FABLE,
  });

  expect(nearExpiry).toEqual({
    level: LEVELS.NEAR,
    text: `Cache expires in about 9 min. After that ${REBUILD}.`,
  });
});

test("an expired cache names how long ago and the cost of the rebuild", () => {
  expect(cacheNotice({ cache: hourCacheEndingAt(NOW - MINUTE_MS), now: NOW, tokens: TOKENS, price: FABLE })).toEqual({
    level: LEVELS.PAST,
    text: `Cache expired 1 min ago: ${REBUILD}.`,
  });
  const atExpiry = cacheNotice({ cache: hourCacheEndingAt(NOW), now: NOW, tokens: TOKENS, price: FABLE });

  expect(atExpiry?.level).toBe(LEVELS.PAST);
});

test("a cache that expired days ago says so in days", () => {
  const threeDaysAgo = hourCacheEndingAt(NOW - 3 * DAY_MS);

  expect(cacheNotice({ cache: threeDaysAgo, now: NOW, tokens: TOKENS, price: FABLE })?.text).toBe(
    `Cache expired 3 days ago: ${REBUILD}.`,
  );
});

test("the notice starts when one sixth of the lifetime is left", () => {
  const atSixth = cacheNotice({
    cache: hourCacheEndingAt(NOW + 10 * MINUTE_MS),
    now: NOW,
    tokens: TOKENS,
    price: FABLE,
  });

  expect(atSixth?.level).toBe(LEVELS.NEAR);
  expect(cacheNotice({ cache: hourCacheEndingAt(NOW + 10 * MINUTE_MS + 1), now: NOW, tokens: TOKENS, price: FABLE }))
    .toBeUndefined();
  expect(cacheNotice({ cache: hourCacheEndingAt(NOW + 11 * MINUTE_MS), now: NOW, tokens: TOKENS, price: FABLE }))
    .toBeUndefined();
});

test("on the five-minute cache the notice starts at 50 seconds left, and the rebuild is priced for it", () => {
  const fiveMinuteCacheLeft = (left: number): CacheReading => {
    return {
      lifetime: CACHE_LIFETIMES.FIVE_MINUTES,
      expiresAt: NOW + left,
      isWarm: true,
    };
  };

  expect(cacheNotice({ cache: fiveMinuteCacheLeft(50000), now: NOW, tokens: TOKENS, price: FABLE })).toEqual({
    level: LEVELS.NEAR,
    text: "Cache expires in about 1 min. After that the next prompt rebuilds all 300K, "
      + "an estimated $3.00 at list price.",
  });
  expect(cacheNotice({ cache: fiveMinuteCacheLeft(50001), now: NOW, tokens: TOKENS, price: FABLE })).toBeUndefined();
});

test("there is no notice without a reading or without an expiry", () => {
  const noExpiry: CacheReading = {
    lifetime: CACHE_LIFETIMES.ONE_HOUR,
    expiresAt: null,
    isWarm: false,
  };

  expect(cacheNotice({ cache: null, now: NOW, tokens: TOKENS, price: FABLE })).toBeUndefined();
  expect(cacheNotice({ cache: noExpiry, now: NOW, tokens: TOKENS, price: FABLE })).toBeUndefined();
});

test("there is no notice, near or past, when the rebuild costs less than one cent", () => {
  const dollarPerMillion: ModelPrice = {
    input: 1,
    output: 1,
    cacheRead: 1,
  };
  const nearExpiry = hourCacheEndingAt(NOW + 9 * MINUTE_MS);
  const pastExpiry = hourCacheEndingAt(NOW - MINUTE_MS);

  expect(cacheNotice({ cache: nearExpiry, now: NOW, tokens: 5000, price: dollarPerMillion })).toEqual({
    level: LEVELS.NEAR,
    text: "Cache expires in about 9 min. After that the next prompt rebuilds all 5K, an estimated $0.01 at list price.",
  });
  expect(cacheNotice({ cache: pastExpiry, now: NOW, tokens: 5000, price: dollarPerMillion })?.level).toBe(LEVELS.PAST);
  expect(cacheNotice({ cache: nearExpiry, now: NOW, tokens: 4999, price: dollarPerMillion })).toBeUndefined();
  expect(cacheNotice({ cache: pastExpiry, now: NOW, tokens: 4999, price: dollarPerMillion })).toBeUndefined();
});

test("a cache is near expiry from one sixth of its lifetime left until it expires", () => {
  const hourSixth = LIFETIME_MS[CACHE_LIFETIMES.ONE_HOUR] / 6;
  const fiveMinuteSixth = LIFETIME_MS[CACHE_LIFETIMES.FIVE_MINUTES] / 6;

  expect(isNearExpiry(CACHE_LIFETIMES.ONE_HOUR, hourSixth)).toBe(true);
  expect(isNearExpiry(CACHE_LIFETIMES.ONE_HOUR, hourSixth + 1)).toBe(false);
  expect(isNearExpiry(CACHE_LIFETIMES.FIVE_MINUTES, fiveMinuteSixth)).toBe(true);
  expect(isNearExpiry(CACHE_LIFETIMES.FIVE_MINUTES, fiveMinuteSixth + 1)).toBe(false);
  expect(isNearExpiry(CACHE_LIFETIMES.ONE_HOUR, 1)).toBe(true);
  expect(isNearExpiry(CACHE_LIFETIMES.ONE_HOUR, 0)).toBe(false);
});
