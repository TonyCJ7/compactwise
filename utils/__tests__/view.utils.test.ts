import { expect, test } from "claude-code/testing";

import { DAY_MS, LIFETIME_MS, MINUTE_MS } from "../../constants/cache.constants";
import { CACHE_LIFETIMES } from "../../constants/price.constants";
import { LEVELS } from "../../constants/view.constants";
import type { Snapshot } from "../../types/snapshot.types";
import type { CacheLifetime, CacheReading } from "../../types/state.types";
import { readBandView } from "../view.utils";

const NOW = 5000000000;
const WINDOW = 1000000;
const LARGE_CONTEXT = 400000;
const REBUILD = "the next prompt rebuilds all 400K, an estimated $6.40 at list price";

const chatAt = (tokens: number, change: Partial<Snapshot> = {}): Snapshot => {
  return {
    context: {
      tokens,
      window: WINDOW,
      isEstimated: false,
    },
    model: "claude-fable-5-2",
    fixedPartTokens: null,
    cache: null,
    isCacheMeasured: true,
    now: NOW,
    isTurnRunning: false,
    compactedSizes: null,
    isAwaitingCompactedSize: false,
    promptLog: [],
    runningTurn: {
      text: "",
      requests: 0,
      dollars: 0,
    },
    options: {
      extraPrices: {
        prices: {},
        unread: [],
      },
      keepsPromptText: true,
    },
    ...change,
  };
};

const cacheEndingIn = (timeLeft: number, lifetime: CacheLifetime = CACHE_LIFETIMES.ONE_HOUR): CacheReading => {
  return {
    lifetime,
    expiresAt: NOW + timeLeft,
    isWarm: timeLeft > 0,
  };
};

test("a chat that needs no attention is one calm row", () => {
  const view = readBandView(chatAt(LARGE_CONTEXT, { cache: cacheEndingIn(42 * MINUTE_MS) }), false);

  expect(view).toEqual({
    level: LEVELS.CALM,
    share: 0.4,
    figure: "400K of 1M · 40%",
    cache: {
      level: LEVELS.CALM,
      text: "1h cache 42m",
    },
    cost: {
      level: LEVELS.NOTE,
      text: "$0.08/req",
    },
    notices: [],
  });
});

test("the band is not drawn while the window is unknown", () => {
  const unknownWindow = chatAt(LARGE_CONTEXT, {
    context: {
      tokens: LARGE_CONTEXT,
      window: 0,
      isEstimated: false,
    },
  });

  expect(readBandView(unknownWindow, false)).toBeNull();
});

test("a context above the window fills the bar and no more", () => {
  expect(readBandView(chatAt(2 * WINDOW), false)?.share).toBe(1);
  expect(readBandView(chatAt(0), false)?.share).toBe(0);
});

test("with no cache reading there is no cache part", () => {
  expect(readBandView(chatAt(LARGE_CONTEXT), false)?.cache).toBeNull();
});

test("a warm cache with no expiry shows its lifetime only", () => {
  const noExpiry: CacheReading = {
    lifetime: CACHE_LIFETIMES.ONE_HOUR,
    expiresAt: null,
    isWarm: true,
  };

  expect(readBandView(chatAt(LARGE_CONTEXT, { cache: noExpiry }), false)?.cache).toEqual({
    level: LEVELS.CALM,
    text: "1h cache",
  });
});

test("a cold cache reads as expired, also when its expiry time is still ahead", () => {
  const coldAhead: CacheReading = {
    lifetime: CACHE_LIFETIMES.ONE_HOUR,
    expiresAt: NOW + 30 * MINUTE_MS,
    isWarm: false,
  };
  const expired = {
    level: LEVELS.PAST,
    text: "1h cache expired",
  };

  expect(readBandView(chatAt(LARGE_CONTEXT, { cache: cacheEndingIn(-MINUTE_MS) }), false)?.cache).toEqual(expired);
  expect(readBandView(chatAt(LARGE_CONTEXT, { cache: coldAhead }), false)?.cache).toEqual(expired);
});

test("a warm cache whose expiry has passed since the last reading reads as expired", () => {
  const passed: CacheReading = {
    lifetime: CACHE_LIFETIMES.ONE_HOUR,
    expiresAt: NOW,
    isWarm: true,
  };

  expect(readBandView(chatAt(LARGE_CONTEXT, { cache: passed }), false)?.cache?.text).toBe("1h cache expired");
});

test("the cache part turns yellow when the expiry notice starts, on both lifetimes", () => {
  const hourNoticeMs = LIFETIME_MS[CACHE_LIFETIMES.ONE_HOUR] / 6;
  const fiveMinuteNoticeMs = LIFETIME_MS[CACHE_LIFETIMES.FIVE_MINUTES] / 6;
  const cacheOf = (cache: CacheReading) => readBandView(chatAt(LARGE_CONTEXT, { cache }), false)?.cache;

  expect(cacheOf(cacheEndingIn(hourNoticeMs))).toEqual({
    level: LEVELS.NEAR,
    text: "1h cache 10m",
  });
  expect(cacheOf(cacheEndingIn(hourNoticeMs + 1))?.level).toBe(LEVELS.CALM);
  expect(cacheOf(cacheEndingIn(fiveMinuteNoticeMs, CACHE_LIFETIMES.FIVE_MINUTES))).toEqual({
    level: LEVELS.NEAR,
    text: "5m cache 1m",
  });
  expect(cacheOf(cacheEndingIn(fiveMinuteNoticeMs + 1, CACHE_LIFETIMES.FIVE_MINUTES))?.level).toBe(LEVELS.CALM);
});

test("the cache notices show between turns and not while a turn runs", () => {
  const near = chatAt(LARGE_CONTEXT, { cache: cacheEndingIn(9 * MINUTE_MS) });
  const past = chatAt(LARGE_CONTEXT, { cache: cacheEndingIn(-MINUTE_MS) });

  expect(readBandView(near, false)?.notices).toEqual([
    {
      level: LEVELS.NEAR,
      text: `Cache expires in about 9 min. After that ${REBUILD}.`,
    },
  ]);
  expect(readBandView(past, false)?.notices).toEqual([
    {
      level: LEVELS.PAST,
      text: `Cache expired 1 min ago: ${REBUILD}.`,
    },
  ]);
  expect(readBandView(near, true)?.notices).toEqual([]);
  expect(readBandView(past, true)?.notices).toEqual([]);
});

test("a model without a price has no cost part and a notice that names the option", () => {
  const unpriced = chatAt(LARGE_CONTEXT, {
    model: "made-up-model",
    cache: cacheEndingIn(-MINUTE_MS),
  });
  const view = readBandView(unpriced, false);

  expect(view?.cost).toBeNull();
  expect(view?.notices).toEqual([
    {
      level: LEVELS.NOTE,
      text: "No price data for made-up-model, so costs are not shown. "
        + "Add its price in the \"Extra model prices\" option.",
    },
  ]);
});

test("before any model is known there is no cost part and no notice", () => {
  const view = readBandView(chatAt(LARGE_CONTEXT, { model: null }), false);

  expect(view?.cost).toBeNull();
  expect(view?.notices).toEqual([]);
});

test("extra prices that cannot be read are named", () => {
  const options = {
    extraPrices: {
      prices: {},
      unread: ["a", "b"],
    },
    keepsPromptText: true,
  };

  expect(readBandView(chatAt(LARGE_CONTEXT, { options }), false)?.notices).toEqual([
    {
      level: LEVELS.NOTE,
      text: "Cannot read these extra model prices: a, b. Write each as model=input/output/cacheRead.",
    },
  ]);
});

test("the band is red and says auto-compact is close from the size that reads 90%", () => {
  const belowNinety = readBandView(chatAt(894999), false);
  const atNinety = readBandView(chatAt(895000), false);

  expect(belowNinety?.figure).toBe("895K of 1M · 89%");
  expect(belowNinety?.level).toBe(LEVELS.CALM);
  expect(belowNinety?.notices).toEqual([]);
  expect(atNinety?.figure).toBe("895K of 1M · 90%");
  expect(atNinety?.level).toBe(LEVELS.PAST);
  expect(atNinety?.notices).toEqual([
    {
      level: LEVELS.PAST,
      text: "Context is 90% full. Auto-compact is close.",
    },
  ]);
});

test("a size that is an estimate is marked in the figure and not in the cost", () => {
  const estimated = chatAt(60200, {
    context: {
      tokens: 60200,
      window: WINDOW,
      isEstimated: true,
    },
  });
  const view = readBandView(estimated, false);

  expect(view?.figure).toBe("~60.2K of 1M · 6%");
  expect(view?.cost?.text).toBe("$0.01/req");
  expect(readBandView(chatAt(60200), false)?.figure).toBe("60.2K of 1M · 6%");
});

test("a cache time carried over from before a resume is marked until this process measures the cache", () => {
  const carried = chatAt(LARGE_CONTEXT, {
    cache: cacheEndingIn(12 * MINUTE_MS),
    isCacheMeasured: false,
  });
  const measured = chatAt(LARGE_CONTEXT, { cache: cacheEndingIn(12 * MINUTE_MS) });
  const carriedPast = chatAt(LARGE_CONTEXT, {
    cache: cacheEndingIn(-3 * DAY_MS),
    isCacheMeasured: false,
  });

  expect(readBandView(carried, false)?.cache).toEqual({
    level: LEVELS.CALM,
    text: "1h cache ~12m",
  });
  expect(readBandView(measured, false)?.cache?.text).toBe("1h cache 12m");
  expect(readBandView(carriedPast, false)?.cache).toEqual({
    level: LEVELS.PAST,
    text: "1h cache expired",
  });
  expect(readBandView(carriedPast, false)?.notices).toEqual([
    {
      level: LEVELS.PAST,
      text: `Cache expired 3 days ago: ${REBUILD}.`,
    },
  ]);
});
