import { expect, test } from "claude-code/testing";

import { DAY_MS, LIFETIME_MS, MINUTE_MS } from "../../constants/cache.constants";
import { CACHE_LIFETIMES } from "../../constants/price.constants";
import { CHECK_STATUSES, EMPTY_TRACKING } from "../../constants/check.constants";
import { EMPTY_TURN } from "../../constants/prompt.constants";
import { AUTO_COMPACT_MODES } from "../../constants/store.constants";
import {
  BAND_ACTIONS,
  COMPACT_NOW_LABEL,
  COMPACTING_TEXT,
  DETAILS_ACTIONS,
  LEVELS,
  NO_COMPACT_NEEDED_TEXT,
  NO_PROMPT_TEXT,
  NOT_NEEDED_TEXT,
  ROW_GAP,
  TIGHT_ROW_GAP,
} from "../../constants/view.constants";
import type { Snapshot } from "../../types/snapshot.types";
import type { DetailsAction } from "../../types/view.types";
import type {
  AutoCompactMode,
  AutoCompactReading,
  CacheLifetime,
  CacheReading,
  CheckRecord,
  ContextReading,
  MayBeNull,
  PromptRecord,
  Tracking,
} from "../../types/state.types";
import { readCostChart } from "../chart.utils";
import { snapshotAt } from "../snapshot.test.utils";
import { readBandView, readDetailsView, rowGapOf, tightRowGapOf } from "../view.utils";

const NOW = 5000000000;
const WINDOW = 1000000;
const LARGE_CONTEXT = 400000;
const REBUILD = "the next prompt rebuilds all 400K, an estimated $6.40 at list price";
const COMPACTED_SIZES = {
  contextTokens: 100000,
  writtenTokens: 75000,
};
const AUTO_COMPACT_AT_967K: AutoCompactReading = {
  atTokens: 967000,
  windowTokens: WINDOW,
};
const AUTO_COMPACT_AT_367K: AutoCompactReading = {
  atTokens: 367000,
  windowTokens: 400000,
};
const LARGE_PROMPT_SIZE_20 = [20, 20, 20, 20, 20];
const COMPACT_NOW_BUTTON = {
  action: BAND_ACTIONS.COMPACT_NOW,
  label: COMPACT_NOW_LABEL,
  isMain: true,
};

const AFTER_ONE_REQUEST = {
  ...EMPTY_TURN,
  requests: 1,
};

const chatAt = (tokens: number, change: Partial<Snapshot> = {}): Snapshot => {
  return snapshotAt(tokens, {
    now: NOW,
    runningTurn: AFTER_ONE_REQUEST,
    ...change,
  });
};

const budgetChatAt = (tokens: number, change: Partial<Snapshot> = {}): Snapshot => {
  return chatAt(tokens, {
    compactedSizes: COMPACTED_SIZES,
    ...change,
  });
};

const contextWith = (tokens: number, autoCompact: AutoCompactReading): ContextReading => {
  return {
    tokens,
    window: WINDOW,
    isEstimated: false,
    autoCompact,
  };
};

const textsOf = (snapshot: Snapshot): string[] => {
  return (readBandView(snapshot, false)?.notices ?? []).map((notice) => notice.text);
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
    budget: null,
    overspend: null,
    buttons: [],
    notices: [],
    question: null,
  });
});

test("the band is not drawn while the window is unknown", () => {
  const unknownWindow = chatAt(LARGE_CONTEXT, {
    context: {
      tokens: LARGE_CONTEXT,
      window: 0,
      isEstimated: false,
      autoCompact: null,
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

test("with auto-compact off the band is red and says how full the context is from the size that reads 90%", () => {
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
      text: "Context is 90% full.",
    },
  ]);
});

test("a size that is an estimate is marked in the figure and not in the cost", () => {
  const estimated = chatAt(60200, {
    context: {
      tokens: 60200,
      window: WINDOW,
      isEstimated: true,
      autoCompact: null,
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

test("the budget part counts the requests left, green above the large prompt size and yellow at or below it", () => {
  const calm = readBandView(budgetChatAt(LARGE_CONTEXT, { carriedDollars: 0.6 }), false);
  const near = readBandView(budgetChatAt(LARGE_CONTEXT, {
    carriedDollars: 0.6,
    recentRequestCounts: LARGE_PROMPT_SIZE_20,
  }), false);
  const lastRequest = readBandView(budgetChatAt(LARGE_CONTEXT, { carriedDollars: 1.62 }), false);

  expect(calm?.budget).toEqual({
    level: LEVELS.CALM,
    text: "next prompt budget ~18 requests · compact if more",
  });
  expect(calm?.level).toBe(LEVELS.CALM);
  expect(calm?.overspend).toBeNull();
  expect(calm?.buttons).toEqual([]);
  expect(near?.budget).toEqual({
    level: LEVELS.NEAR,
    text: "next prompt budget ~18 requests · compact if more",
  });
  expect(near?.level).toBe(LEVELS.NEAR);
  expect(lastRequest?.budget?.text).toBe("next prompt budget ~1 request · compact if more");
});

test("an overspent chat is red, with the overspend and \"Compact now\" on the second row", () => {
  const view = readBandView(budgetChatAt(LARGE_CONTEXT, { carriedDollars: 2.52 }), false);

  expect(view?.level).toBe(LEVELS.PAST);
  expect(view?.budget).toBeNull();
  expect(view?.overspend).toEqual({
    level: LEVELS.PAST,
    text: "overspent $0.84",
  });
  expect(view?.buttons).toEqual([COMPACT_NOW_BUTTON]);
});

test("\"Compact now\" is hidden while a turn runs, and the overspend stays", () => {
  const view = readBandView(budgetChatAt(LARGE_CONTEXT, { carriedDollars: 2.52 }), true);

  expect(view?.overspend?.text).toBe("overspent $0.84");
  expect(view?.buttons).toEqual([]);
});

test("while the mod compacts the budget part reads \"Compacting…\" and the second row is gone", () => {
  const view = readBandView(budgetChatAt(LARGE_CONTEXT, {
    carriedDollars: 2.52,
    isCompacting: true,
  }), false);

  expect(view?.budget).toEqual({
    level: LEVELS.NOTE,
    text: COMPACTING_TEXT,
  });
  expect(view?.overspend).toBeNull();
  expect(view?.buttons).toEqual([]);
});

test("there is no budget part without a budget, or when the chat is no bigger than a compacted chat", () => {
  const cold: CacheReading = {
    lifetime: CACHE_LIFETIMES.ONE_HOUR,
    expiresAt: NOW - MINUTE_MS,
    isWarm: false,
  };

  expect(readBandView(chatAt(LARGE_CONTEXT), false)?.budget).toBeNull();
  expect(readBandView(budgetChatAt(LARGE_CONTEXT, { model: "made-up-model" }), false)?.budget).toBeNull();
  expect(readBandView(budgetChatAt(100000), false)?.budget).toEqual({
    level: LEVELS.NOTE,
    text: NO_COMPACT_NEEDED_TEXT,
  });
  expect(readBandView(budgetChatAt(50000, { carriedDollars: 2.52 }), false)?.overspend).toBeNull();
  expect(readBandView(budgetChatAt(LARGE_CONTEXT, { cache: cold }), false)?.budget).toBeNull();
});

test("a small chat says no compact is needed yet, and a chat with no measure says nothing", () => {
  const small = budgetChatAt(100000);

  expect(readBandView(small, false)?.budget).toEqual({
    level: LEVELS.NOTE,
    text: NO_COMPACT_NEEDED_TEXT,
  });
  expect(readBandView(chatAt(100000), false)?.budget).toBeNull();
  expect(readDetailsView(chatAt(100000)).rows.find((row) => row.label === "Budget")).toBeUndefined();
  expect(readBandView(budgetChatAt(100001), false)?.budget?.text)
    .toMatch(/^next prompt budget ~\d+ requests? · compact if more$/);
  expect(readBandView(budgetChatAt(LARGE_CONTEXT), false)?.budget?.text)
    .toBe("next prompt budget ~28 requests · compact if more");
});

test("near auto-compact with requests left the note says how many requests auto-compact comes early", () => {
  const view = readBandView(budgetChatAt(880000, {
    context: contextWith(880000, AUTO_COMPACT_AT_967K),
    compactedSizes: {
      contextTokens: 500000,
      writtenTokens: 75000,
    },
    carriedDollars: 0.37,
  }), false);

  expect(view?.notices).toEqual([
    {
      level: LEVELS.NEAR,
      text: "Auto-compact is close. It runs 18 requests before a compact pays off.",
    },
  ]);
  expect(view?.level).toBe(LEVELS.CALM);
});

test("an auto-compact window below the model's window asks to raise it", () => {
  const context = contextWith(340000, AUTO_COMPACT_AT_367K);

  expect(textsOf(budgetChatAt(340000, { context }))).toEqual([
    "Auto-compact is close. It runs 34 requests before a compact pays off. Raise the auto-compact window to go on.",
  ]);
  expect(textsOf(budgetChatAt(340000, {
    context,
    carriedDollars: 2,
  }))).toEqual([]);
  expect(textsOf(chatAt(340000, { context }))).toEqual([]);
});

test("the auto-compact note starts at the size that reads 90% of the threshold", () => {
  expect(textsOf(budgetChatAt(328464, { context: contextWith(328464, AUTO_COMPACT_AT_367K) }))).toEqual([]);
  expect(textsOf(budgetChatAt(328465, { context: contextWith(328465, AUTO_COMPACT_AT_367K) }))).toHaveLength(1);
});

test("with auto-compact off a 90% full context is red and says nothing about auto-compact", () => {
  const view = readBandView(budgetChatAt(900000, { carriedDollars: 0.6 }), false);

  expect(view?.level).toBe(LEVELS.PAST);
  expect(view?.notices).toEqual([
    {
      level: LEVELS.PAST,
      text: "Context is 90% full.",
    },
  ]);
  expect(JSON.stringify(view)).not.toContain("Auto-compact");
});

test("with auto-compact on a full context is red from the budget only", () => {
  const context = contextWith(950000, AUTO_COMPACT_AT_967K);
  const overspent = readBandView(budgetChatAt(950000, {
    context,
    carriedDollars: 2,
  }), false);
  const withBudget = readBandView(budgetChatAt(950000, { context }), false);

  expect(overspent?.level).toBe(LEVELS.PAST);
  expect(overspent?.notices).toEqual([]);
  expect(withBudget?.level).toBe(LEVELS.NEAR);
  expect(withBudget?.notices.map((notice) => notice.text)).toEqual([
    "Auto-compact is close. It runs 10 requests before a compact pays off.",
  ]);
});

test("a budget above $0 under one request reads \"next prompt: compact first\" in red with the button", () => {
  const view = readBandView(budgetChatAt(LARGE_CONTEXT, { carriedDollars: 1.65 }), false);

  expect(view?.level).toBe(LEVELS.PAST);
  expect(view?.budget).toEqual({
    level: LEVELS.PAST,
    text: "next prompt: compact first",
  });
  expect(view?.overspend).toBeNull();
  expect(JSON.stringify(view)).not.toContain("overspent");
  expect(view?.buttons).toEqual([COMPACT_NOW_BUTTON]);
});

const WARM_CACHE_AT_ZERO: CacheReading = {
  lifetime: CACHE_LIFETIMES.ONE_HOUR,
  expiresAt: NOW,
  isWarm: true,
};
const COLD_CACHE_WITHOUT_EXPIRY: CacheReading = {
  lifetime: CACHE_LIFETIMES.ONE_HOUR,
  expiresAt: null,
  isWarm: false,
};

test("an expired cache hides the budget texts", () => {
  const expired = cacheEndingIn(-MINUTE_MS);
  const budgetOf = (change: Partial<Snapshot>) => readBandView(budgetChatAt(LARGE_CONTEXT, change), false)?.budget;
  const count = {
    level: LEVELS.CALM,
    text: "next prompt budget ~28 requests · compact if more",
  };

  for (const carriedDollars of [0.6, 1.65, 2.52]) {
    const view = readBandView(budgetChatAt(LARGE_CONTEXT, {
      cache: expired,
      carriedDollars,
    }), false);

    expect(view?.budget).toBeNull();
    expect(view?.overspend).toBeNull();
    expect(view?.cache?.text).toBe("1h cache expired");
  }

  expect(readBandView(budgetChatAt(100000, { cache: expired }), false)?.budget).toBeNull();
  expect(readBandView(budgetChatAt(LARGE_CONTEXT, {
    cache: expired,
    carriedDollars: 1.65,
  }), false)?.buttons).toEqual([COMPACT_NOW_BUTTON]);
  expect(readBandView(budgetChatAt(LARGE_CONTEXT, {
    cache: expired,
    carriedDollars: 2.52,
  }), false)?.level).toBe(LEVELS.PAST);
  expect(budgetOf({ cache: WARM_CACHE_AT_ZERO })).toBeNull();
  expect(budgetOf({ cache: cacheEndingIn(1) })).toEqual(count);
  expect(budgetOf({ cache: null })).toEqual(count);
  expect(budgetOf({ cache: COLD_CACHE_WITHOUT_EXPIRY })).toBeNull();
  expect(budgetOf({
    cache: expired,
    isCompacting: true,
  })).toEqual({
    level: LEVELS.NOTE,
    text: COMPACTING_TEXT,
  });
  expect(readDetailsView(budgetChatAt(LARGE_CONTEXT, {
    cache: expired,
    carriedDollars: 0.6,
  })).rows.map((row) => row.label)).toEqual(["Cache", "Context", "Now"]);
});

test("an expired cache leaves the auto-compact note out, with its count of requests", () => {
  const note = "Auto-compact is close. It runs 18 requests before a compact pays off.";
  const notesOf = (change: Partial<Snapshot>): string[] => {
    return textsOf(budgetChatAt(880000, {
      context: contextWith(880000, AUTO_COMPACT_AT_967K),
      compactedSizes: {
        contextTokens: 500000,
        writtenTokens: 75000,
      },
      carriedDollars: 0.37,
      ...change,
    })).filter((text) => text.startsWith("Auto-compact"));
  };

  expect(notesOf({ cache: cacheEndingIn(-MINUTE_MS) })).toEqual([]);
  expect(notesOf({ cache: WARM_CACHE_AT_ZERO })).toEqual([]);
  expect(notesOf({ cache: COLD_CACHE_WITHOUT_EXPIRY })).toEqual([]);
  expect(notesOf({
    cache: cacheEndingIn(-MINUTE_MS),
    isCompacting: true,
  })).toEqual([]);
  expect(notesOf({ cache: cacheEndingIn(1) })).toEqual([note]);
  expect(notesOf({ cache: null })).toEqual([note]);
});

test("with no request since the last compact or clear, no cache figure is shown and the budget is", () => {
  const afterReset = {
    carriedDollars: 0.6,
    promptLog: [],
    runningTurn: EMPTY_TURN,
  };
  const bandOf = (change: Partial<Snapshot>) => readBandView(budgetChatAt(LARGE_CONTEXT, {
    ...afterReset,
    ...change,
  }), false);
  const cacheNotesOf = (change: Partial<Snapshot>): string[] => {
    return (bandOf(change)?.notices ?? [])
      .map((notice) => notice.text)
      .filter((text) => text.startsWith("Cache"));
  };
  const keptPrompt = {
    ...EMPTY_TURN,
    text: "go",
    requests: 1,
  };

  for (const cache of [cacheEndingIn(-3 * DAY_MS), cacheEndingIn(5 * MINUTE_MS), cacheEndingIn(42 * MINUTE_MS)]) {
    expect(bandOf({ cache })?.cache).toBeNull();
    expect(cacheNotesOf({ cache })).toEqual([]);
    expect(readDetailsView(budgetChatAt(LARGE_CONTEXT, {
      ...afterReset,
      cache,
    })).rows.map((row) => row.label)).toEqual(["Context", "Now", "Budget"]);
  }

  expect(bandOf({ cache: cacheEndingIn(-3 * DAY_MS) })?.budget).toEqual({
    level: LEVELS.CALM,
    text: "next prompt budget ~18 requests · compact if more",
  });
  expect(bandOf({
    cache: cacheEndingIn(-3 * DAY_MS),
    promptLog: [keptPrompt],
  })?.cache?.text).toBe("1h cache expired");
  expect(cacheNotesOf({
    cache: cacheEndingIn(-3 * DAY_MS),
    promptLog: [keptPrompt],
  })).toEqual([`Cache expired 3 days ago: ${REBUILD}.`]);
  expect(bandOf({
    cache: cacheEndingIn(42 * MINUTE_MS),
    runningTurn: keptPrompt,
  })?.cache?.text).toBe("1h cache 42m");
});

test("the details view gives the heading and the four rows with the test figures", () => {
  const view = readDetailsView(budgetChatAt(LARGE_CONTEXT, {
    cache: cacheEndingIn(42 * MINUTE_MS),
    carriedDollars: 0.6,
  }));

  expect(view.heading).toBe("fable-5-2 · 1h cache");
  expect(view.rows).toEqual([
    {
      label: "Cache",
      text: "● warm, expires in 42 min · rebuild if cold $6.40",
      level: LEVELS.CALM,
      card: {
        figure: "warm",
        unit: "",
        detail: "expires in 42 min · rebuild if cold $6.40",
      },
    },
    {
      label: "Context",
      text: "400K of 1M · 40%",
      level: LEVELS.CALM,
      share: 0.4,
      card: {
        figure: "40%",
        unit: "",
        detail: "400K of 1M",
      },
    },
    {
      label: "Now",
      text: "$0.08 per request → $0.02 after a compact",
      level: LEVELS.NOTE,
      card: {
        figure: "$0.08",
        unit: "per request",
        detail: "→ $0.02 after a compact",
      },
    },
    {
      label: "Budget",
      text: "next prompt budget ~18 requests · compact if more · at 400K, less as the chat grows · "
        + "a compact costs $1.68 · carried so far $0.60",
      level: LEVELS.CALM,
      card: {
        figure: "~18",
        unit: "requests for your next prompt · compact if more",
        detail: "at 400K, less as the chat grows · a compact costs $1.68 · carried so far $0.60",
      },
    },
  ]);
});

test("the Budget row starts with the band's own budget text and takes the band's level", () => {
  const budgetRowOf = (snapshot: Snapshot) => readDetailsView(snapshot).rows.find((row) => row.label === "Budget");

  expect(budgetRowOf(budgetChatAt(LARGE_CONTEXT, { carriedDollars: 2.52 }))).toEqual({
    label: "Budget",
    text: "overspent $0.84 · a compact costs $1.68 · carried so far $2.52",
    level: LEVELS.PAST,
    card: {
      figure: "$0.84",
      unit: "overspent",
      detail: "a compact costs $1.68 · carried so far $2.52",
    },
  });
  expect(budgetRowOf(budgetChatAt(LARGE_CONTEXT, { carriedDollars: 1.65 }))).toEqual({
    label: "Budget",
    text: "next prompt: compact first · a compact costs $1.68 · carried so far $1.65",
    level: LEVELS.PAST,
    card: {
      figure: "0",
      unit: "requests for your next prompt · compact first",
      detail: "a compact costs $1.68 · carried so far $1.65",
    },
  });
  expect(budgetRowOf(budgetChatAt(LARGE_CONTEXT, {
    carriedDollars: 0.6,
    recentRequestCounts: LARGE_PROMPT_SIZE_20,
  }))?.level).toBe(LEVELS.NEAR);
  expect(budgetRowOf(budgetChatAt(100000, { carriedDollars: 0.6 }))).toEqual({
    label: "Budget",
    text: `${NO_COMPACT_NEEDED_TEXT} · the count starts near 100K`,
    level: LEVELS.CALM,
    card: {
      figure: NOT_NEEDED_TEXT,
      unit: "",
      detail: "the count starts near 100K",
    },
  });
  expect(budgetRowOf(budgetChatAt(LARGE_CONTEXT, {
    carriedDollars: 2.52,
    isCompacting: true,
  }))).toEqual({
    label: "Budget",
    text: COMPACTING_TEXT,
    level: LEVELS.NOTE,
    card: {
      figure: "Compacting…",
      unit: "",
      detail: "",
    },
  });
});

test("a chat no bigger than a compacted chat shows its price per request with no arrow", () => {
  const nowRow = readDetailsView(budgetChatAt(100000)).rows.find((row) => row.label === "Now");

  expect(nowRow?.text).toBe("$0.02 per request");
});

test("with no price the Now and Budget rows are left out, and the cache row names no rebuild cost", () => {
  const view = readDetailsView(budgetChatAt(LARGE_CONTEXT, {
    model: "made-up-model",
    cache: cacheEndingIn(42 * MINUTE_MS),
  }));

  expect(view.heading).toBe("made-up-model · 1h cache");
  expect(view.rows.map((row) => row.label)).toEqual(["Cache", "Context"]);
  expect(view.rows[0]?.text).toBe("● warm, expires in 42 min");
});

test("with no cache reading the Cache row is left out and the heading names the model only", () => {
  const view = readDetailsView(budgetChatAt(LARGE_CONTEXT));

  expect(view.heading).toBe("fable-5-2");
  expect(view.rows.map((row) => row.label)).toEqual(["Context", "Now", "Budget"]);
  expect(readDetailsView(chatAt(LARGE_CONTEXT, { model: null })).heading).toBe("");
});

test("the Cache row of an expired cache, of a cache with no expiry and of a time carried from a resume", () => {
  const cacheRowOf = (snapshot: Snapshot) => readDetailsView(snapshot).rows[0];
  const noExpiry: CacheReading = {
    lifetime: CACHE_LIFETIMES.ONE_HOUR,
    expiresAt: null,
    isWarm: true,
  };

  expect(cacheRowOf(chatAt(LARGE_CONTEXT, { cache: cacheEndingIn(-MINUTE_MS) }))).toEqual({
    label: "Cache",
    text: "● expired · the next prompt rebuilds it for $6.40",
    level: LEVELS.PAST,
    card: {
      figure: "expired",
      unit: "",
      detail: "the next prompt rebuilds it for $6.40",
    },
  });
  expect(cacheRowOf(chatAt(LARGE_CONTEXT, { cache: noExpiry }))?.text).toBe("● warm · rebuild if cold $6.40");
  expect(cacheRowOf(chatAt(LARGE_CONTEXT, { cache: cacheEndingIn(9 * MINUTE_MS) }))?.level).toBe(LEVELS.NEAR);
  expect(cacheRowOf(chatAt(LARGE_CONTEXT, {
    cache: cacheEndingIn(12 * MINUTE_MS),
    isCacheMeasured: false,
  }))?.text).toBe("● warm, expires in ~12 min · rebuild if cold $6.40");
});

test("the prompts are listed newest first, and a prompt with no kept text says so", () => {
  const view = readDetailsView(chatAt(LARGE_CONTEXT, {
    promptLog: [
      {
        text: "add the option to",
        requests: 9,
        dollars: 0.84,
        parts: null,
      },
      {
        text: "",
        requests: 6,
        dollars: 0.51,
        parts: null,
      },
      {
        text: "refactor the price table",
        requests: 14,
        dollars: 1.32,
        parts: null,
      },
    ],
  }));

  expect(view.prompts).toEqual([
    {
      serial: "3",
      text: "refactor the price table",
      isTyped: true,
      requests: "14",
      dollars: "$1.32",
    },
    {
      serial: "2",
      text: NO_PROMPT_TEXT,
      isTyped: false,
      requests: "6",
      dollars: "$0.51",
    },
    {
      serial: "1",
      text: "add the option to",
      isTyped: true,
      requests: "9",
      dollars: "$0.84",
    },
  ]);
  expect(readDetailsView(chatAt(LARGE_CONTEXT)).prompts).toEqual([]);
});

test("while the window is unknown the details view has no rows, and still has both setting rows", () => {
  const unknownWindow = chatAt(LARGE_CONTEXT, {
    context: {
      tokens: LARGE_CONTEXT,
      window: 0,
      isEstimated: false,
      autoCompact: null,
    },
  });

  expect(readDetailsView(unknownWindow).rows).toEqual([]);
  expect(readDetailsView(unknownWindow).settings.map((setting) => setting.label)).toEqual([
    "Auto compact",
    "Idle compact",
  ]);
});

test("the details view gives the idle compact row, checked only while the switch is on", () => {
  const idleRowOf = (isIdleCompactOn: boolean) => {
    const settings = {
      mode: null,
      isIdleCompactOn,
    };

    return readDetailsView(chatAt(LARGE_CONTEXT, { settings })).settings[1];
  };
  const rowOf = (mark: string, chosen: MayBeNull<DetailsAction>) => ({
    label: "Idle compact",
    options: [
      {
        value: DETAILS_ACTIONS.TOGGLE_IDLE,
        label: "Compact 2 minutes before the cache expires",
        mark,
        hotkey: "i",
      },
    ],
    chosen,
  });

  expect(idleRowOf(false)).toEqual(rowOf("[ ]", null));
  expect(idleRowOf(true)).toEqual(rowOf("[x]", DETAILS_ACTIONS.TOGGLE_IDLE));
});

test("the details view gives the auto compact row first, with the stored mode chosen and none before a choice", () => {
  const marksOf = (mode: MayBeNull<AutoCompactMode>) => {
    const settings = {
      mode,
      isIdleCompactOn: false,
    };
    const [modeRow] = readDetailsView(chatAt(LARGE_CONTEXT, { settings })).settings;

    return modeRow?.options.map((option) => option.mark);
  };

  expect(readDetailsView(chatAt(LARGE_CONTEXT)).settings[0]).toEqual({
    label: "Auto compact",
    options: [
      {
        value: DETAILS_ACTIONS.MODE_OFF,
        label: "Off",
        mark: "( )",
        hotkey: "1",
      },
      {
        value: DETAILS_ACTIONS.MODE_ASK,
        label: "Ask me each time",
        mark: "( )",
        hotkey: "2",
      },
      {
        value: DETAILS_ACTIONS.MODE_AUTO,
        label: "Compact automatically",
        mark: "( )",
        hotkey: "3",
      },
    ],
    chosen: null,
  });
  expect(marksOf(null)).toEqual(["( )", "( )", "( )"]);
  expect(marksOf(AUTO_COMPACT_MODES.OFF)).toEqual(["(•)", "( )", "( )"]);
  expect(marksOf(AUTO_COMPACT_MODES.ASK)).toEqual(["( )", "(•)", "( )"]);
  expect(marksOf(AUTO_COMPACT_MODES.AUTO)).toEqual(["( )", "( )", "(•)"]);
});

test("the band asks the one-time question while it is shown and no mode is stored", () => {
  const notice = "When your budget for this chat is used up, Compactwise can compact the chat before your next prompt. "
    + "To decide, it sends a short digest of the chat and your new prompt to Claude Sonnet through your own "
    + "Claude Code account. A check costs about 2 cents and holds your prompt for a few seconds. "
    + "A compact replaces the earlier messages with a summary.";

  expect(readBandView(chatAt(LARGE_CONTEXT, { isQuestionShown: true }), false)?.question).toEqual({
    text: notice,
    buttons: [
      {
        action: BAND_ACTIONS.MODE_OFF,
        label: "Off",
        isMain: false,
      },
      {
        action: BAND_ACTIONS.MODE_ASK,
        label: "Ask me each time",
        isMain: false,
      },
      {
        action: BAND_ACTIONS.MODE_AUTO,
        label: "Compact automatically",
        isMain: false,
      },
    ],
  });
});

test("the band asks nothing once a mode is stored, or while the question is not shown", () => {
  const questionOf = (isQuestionShown: boolean, mode: MayBeNull<AutoCompactMode>) => {
    const settings = {
      mode,
      isIdleCompactOn: false,
    };

    return readBandView(chatAt(LARGE_CONTEXT, { isQuestionShown, settings }), false)?.question;
  };

  expect(questionOf(true, AUTO_COMPACT_MODES.OFF)).toBeNull();
  expect(questionOf(true, AUTO_COMPACT_MODES.ASK)).toBeNull();
  expect(questionOf(true, AUTO_COMPACT_MODES.AUTO)).toBeNull();
  expect(questionOf(false, null)).toBeNull();
});

test("the question stays while Claude works and while a compact runs", () => {
  const compacting = chatAt(LARGE_CONTEXT, {
    isQuestionShown: true,
    isCompacting: true,
  });

  expect(readBandView(compacting, true)?.question?.buttons).toHaveLength(3);
});

test("while the check runs the band reads it with no button, and \"Compact now\" is hidden", () => {
  const view = readBandView(budgetChatAt(LARGE_CONTEXT, {
    carriedDollars: 2.52,
    checkStatus: CHECK_STATUSES.CHECKING,
  }), false);

  expect(view?.question).toEqual({
    text: "Checking whether to compact first…",
    buttons: [],
  });
  expect(view?.overspend?.text).toBe("overspent $0.84");
  expect(view?.buttons).toEqual([]);
});

test("while the band asks it offers to compact then send, or to send as it is, and hides \"Compact now\"", () => {
  const view = readBandView(budgetChatAt(LARGE_CONTEXT, {
    carriedDollars: 2.52,
    checkStatus: CHECK_STATUSES.ASKING,
  }), false);

  expect(view?.question).toEqual({
    text: "This looks like new work. Compact first?",
    buttons: [
      {
        action: BAND_ACTIONS.COMPACT_THEN_SEND,
        label: "Compact, then send",
        isMain: true,
      },
      {
        action: BAND_ACTIONS.SEND_AS_IS,
        label: "Send as it is",
        isMain: false,
      },
    ],
  });
  expect(view?.buttons).toEqual([]);
});

test("while the mod compacts before a prompt \"Compact now\" is hidden and nothing is asked", () => {
  const view = readBandView(budgetChatAt(LARGE_CONTEXT, {
    carriedDollars: 2.52,
    checkStatus: CHECK_STATUSES.COMPACTING,
  }), false);

  expect(view?.question).toBeNull();
  expect(view?.buttons).toEqual([]);
});

const TRACKED_CHECK: CheckRecord = {
  waitMs: 1400,
  estimateWaitMs: 800,
  estimate: 5,
  actualRequests: 8,
};
const TRACKED: Tracking = {
  checks: [TRACKED_CHECK],
  checkCount: 12,
  checkDollars: 0.11,
  compactionCount: 2,
  compactionDollars: 1.68,
  avoidedDollars: 3.89,
  savingFromTokens: 100000,
  savingCacheExpiresAt: null,
};

const trackingRowsAt = (tracking: Tracking) => readDetailsView(chatAt(LARGE_CONTEXT, { tracking })).tracking;

test("the details view gives what compacting saved, the checks and the estimate's error", () => {
  expect(trackingRowsAt(TRACKED)).toEqual([
    {
      label: "Saved by compacting",
      text: "$2.10 this chat · 2 compactions",
    },
    {
      label: "Checks",
      text: "12 · typical wait 1.4 s · $0.11",
    },
    {
      label: "",
      text: "estimate off by 3 requests on average",
    },
  ]);
});

test("an empty tracking gives no tracking row, also while the window is unknown", () => {
  expect(trackingRowsAt(EMPTY_TRACKING)).toEqual([]);
  expect(readDetailsView(chatAt(LARGE_CONTEXT, {
    context: {
      tokens: LARGE_CONTEXT,
      window: 0,
      isEstimated: false,
      autoCompact: null,
    },
    tracking: TRACKED,
  })).tracking).toHaveLength(3);
});

test("a net saved below zero reads with a minus sign, and one compaction is singular", () => {
  const [saved] = trackingRowsAt({
    ...EMPTY_TRACKING,
    compactionCount: 1,
    compactionDollars: 1.68,
    avoidedDollars: 0.6,
  });

  expect(saved).toEqual({
    label: "Saved by compacting",
    text: "-$1.08 this chat · 1 compaction",
  });
});

test("checks with no compaction give the Checks row only, and no estimate row without both figures", () => {
  expect(trackingRowsAt({
    ...EMPTY_TRACKING,
    checks: [
      {
        ...TRACKED_CHECK,
        actualRequests: null,
      },
    ],
    checkCount: 1,
    checkDollars: 0.02,
  })).toEqual([
    {
      label: "Checks",
      text: "1 · typical wait 1.4 s · $0.02",
    },
  ]);
});

test("a compaction with no check gives the saved row only", () => {
  expect(trackingRowsAt({
    ...EMPTY_TRACKING,
    compactionCount: 1,
    compactionDollars: 0.5,
    avoidedDollars: 0.62,
  }).map((row) => row.label)).toEqual(["Saved by compacting"]);
});

test("a check count with no kept check leaves the typical wait out, and an error of 1 is one request", () => {
  expect(trackingRowsAt({
    ...EMPTY_TRACKING,
    checkCount: 3,
    checkDollars: 0.05,
  })).toEqual([
    {
      label: "Checks",
      text: "3 · $0.05",
    },
  ]);
  expect(trackingRowsAt({
    ...EMPTY_TRACKING,
    checks: [
      {
        ...TRACKED_CHECK,
        actualRequests: 6,
      },
    ],
    checkCount: 1,
  }).at(-1)?.text).toBe("estimate off by 1 request on average");
});

const cardOf = (snapshot: Snapshot, label: string) => {
  return readDetailsView(snapshot).rows.find((row) => row.label === label)?.card;
};

test("the Context card gives the percent, and the size with its estimate mark", () => {
  const estimated = chatAt(LARGE_CONTEXT, {
    context: {
      tokens: LARGE_CONTEXT,
      window: WINDOW,
      isEstimated: true,
      autoCompact: null,
    },
  });

  expect(cardOf(chatAt(LARGE_CONTEXT), "Context")).toEqual({
    figure: "40%",
    unit: "",
    detail: "400K of 1M",
  });
  expect(cardOf(estimated, "Context")?.detail).toBe("~400K of 1M");
});

test("the Cache card of a warm cache with a time, with no time, an expired cache, and with no price", () => {
  const noExpiry: CacheReading = {
    lifetime: CACHE_LIFETIMES.ONE_HOUR,
    expiresAt: null,
    isWarm: true,
  };
  const noPrice = { model: "made-up-model" };

  expect(cardOf(chatAt(LARGE_CONTEXT, { cache: cacheEndingIn(42 * MINUTE_MS) }), "Cache")).toEqual({
    figure: "warm",
    unit: "",
    detail: "expires in 42 min · rebuild if cold $6.40",
  });
  expect(cardOf(chatAt(LARGE_CONTEXT, { cache: cacheEndingIn(12 * MINUTE_MS), isCacheMeasured: false }), "Cache")
    ?.detail).toBe("expires in ~12 min · rebuild if cold $6.40");
  expect(cardOf(chatAt(LARGE_CONTEXT, { cache: noExpiry }), "Cache")).toEqual({
    figure: "warm",
    unit: "",
    detail: "rebuild if cold $6.40",
  });
  expect(cardOf(chatAt(LARGE_CONTEXT, { cache: cacheEndingIn(-MINUTE_MS) }), "Cache")).toEqual({
    figure: "expired",
    unit: "",
    detail: "the next prompt rebuilds it for $6.40",
  });
  expect(cardOf(chatAt(LARGE_CONTEXT, { cache: noExpiry, ...noPrice }), "Cache")).toEqual({
    figure: "warm",
    unit: "",
    detail: "",
  });
  expect(cardOf(chatAt(LARGE_CONTEXT, { cache: cacheEndingIn(42 * MINUTE_MS), ...noPrice }), "Cache")?.detail)
    .toBe("expires in 42 min");
  expect(cardOf(chatAt(LARGE_CONTEXT, { cache: cacheEndingIn(-MINUTE_MS), ...noPrice }), "Cache")).toEqual({
    figure: "expired",
    unit: "",
    detail: "",
  });
});

test("the Now card has no detail when a compact would not lower the price", () => {
  expect(cardOf(budgetChatAt(100000), "Now")).toEqual({
    figure: "$0.02",
    unit: "per request",
    detail: "",
  });
  expect(cardOf(budgetChatAt(LARGE_CONTEXT), "Now")).toEqual({
    figure: "$0.08",
    unit: "per request",
    detail: "→ $0.02 after a compact",
  });
});

test("the Budget card in each state, with the plural rule of formatRequests", () => {
  const costs = "a compact costs $1.68 · carried so far";
  const sizeNote = "at 400K, less as the chat grows";

  expect(cardOf(budgetChatAt(LARGE_CONTEXT, { carriedDollars: 1.62 }), "Budget")).toEqual({
    figure: "~1",
    unit: "request for your next prompt · compact if more",
    detail: `${sizeNote} · ${costs} $1.62`,
  });
  expect(cardOf(budgetChatAt(LARGE_CONTEXT, { carriedDollars: 0.6 }), "Budget")).toEqual({
    figure: "~18",
    unit: "requests for your next prompt · compact if more",
    detail: `${sizeNote} · ${costs} $0.60`,
  });
  expect(cardOf(budgetChatAt(LARGE_CONTEXT, { carriedDollars: 1.65 }), "Budget")).toEqual({
    figure: "0",
    unit: "requests for your next prompt · compact first",
    detail: `${costs} $1.65`,
  });
  expect(cardOf(budgetChatAt(LARGE_CONTEXT, { carriedDollars: 2.52 }), "Budget")).toEqual({
    figure: "$0.84",
    unit: "overspent",
    detail: `${costs} $2.52`,
  });
  expect(cardOf(budgetChatAt(100000, { carriedDollars: 0.6 }), "Budget")).toEqual({
    figure: NOT_NEEDED_TEXT,
    unit: "",
    detail: "the count starts near 100K",
  });
  expect(cardOf(budgetChatAt(LARGE_CONTEXT, { carriedDollars: 2.52, isCompacting: true }), "Budget")).toEqual({
    figure: "Compacting…",
    unit: "",
    detail: "",
  });
});

const compactButtonOf = (change: Partial<Snapshot>) => readDetailsView(budgetChatAt(LARGE_CONTEXT, change)).compact;

test("the pane offers the compact with no key and no main flag, with requests left and with the budget used up", () => {
  const button = {
    action: DETAILS_ACTIONS.COMPACT_NOW,
    label: "Compact now",
  };

  expect(compactButtonOf({ carriedDollars: 0.6 })).toEqual(button);
  expect(compactButtonOf({ carriedDollars: 1.65 })).toEqual(button);
});

test("off the terminal wrapped rows keep a gap and a tight gap in rows, and the terminal has none", () => {
  expect(rowGapOf("vscode")).toBe(ROW_GAP);
  expect(tightRowGapOf("vscode")).toBe(TIGHT_ROW_GAP);
  expect(typeof rowGapOf("desktop")).toBe("number");
  expect(typeof tightRowGapOf("desktop")).toBe("number");
  expect(rowGapOf("terminal")).toBeUndefined();
  expect(tightRowGapOf("terminal")).toBeUndefined();
});

test("the pane offers no compact while a turn or a compact runs, or while the check is not idle", () => {
  expect(compactButtonOf({ isTurnRunning: true })).toBeNull();
  expect(compactButtonOf({ isCompacting: true })).toBeNull();
  expect(compactButtonOf({ checkStatus: CHECK_STATUSES.CHECKING })).toBeNull();
  expect(compactButtonOf({ checkStatus: CHECK_STATUSES.ASKING })).toBeNull();
  expect(compactButtonOf({ checkStatus: CHECK_STATUSES.COMPACTING })).toBeNull();
});

test("the pane offers no compact while the window is unknown", () => {
  const unknownWindow = chatAt(LARGE_CONTEXT, {
    context: {
      tokens: LARGE_CONTEXT,
      window: 0,
      isEstimated: false,
      autoCompact: null,
    },
  });

  expect(readDetailsView(unknownWindow).compact).toBeNull();
});

test("while the window is unknown the chart is still drawn from the prompt log", () => {
  const promptLog: PromptRecord[] = [
    {
      text: "set up the price table for the new models",
      requests: 6,
      dollars: 0.43,
      parts: null,
    },
  ];
  const unknownWindow = chatAt(LARGE_CONTEXT, {
    promptLog,
    context: {
      tokens: LARGE_CONTEXT,
      window: 0,
      isEstimated: false,
      autoCompact: null,
    },
  });

  expect(readDetailsView(unknownWindow).chart).toEqual(readCostChart(promptLog));
  expect(readDetailsView(unknownWindow).chart).not.toBeNull();
});

test("the chart is null with no prompt, and the sample prompts give the chart of the prompt log", () => {
  const promptLog: PromptRecord[] = [
    {
      text: "set up the price table for the new models",
      requests: 6,
      dollars: 0.43,
      parts: {
        cacheRead: 0.22,
        cacheWrite: 0.09,
        output: 0.11,
        input: 0.01,
      },
    },
    {
      text: "why does the idle test fail on the second run",
      requests: 4,
      dollars: 0.3,
      parts: {
        cacheRead: 0.19,
        cacheWrite: 0.04,
        output: 0.06,
        input: 0.01,
      },
    },
  ];
  const chart = readDetailsView(chatAt(LARGE_CONTEXT, { promptLog })).chart;

  expect(readDetailsView(chatAt(LARGE_CONTEXT)).chart).toBeNull();
  expect(chart).not.toBeNull();
  expect(chart).toEqual(readCostChart(promptLog));
  expect(chart?.total).toBe("$0.73");
});

test("each setting option carries its key, and the idle switch carries the i key", () => {
  const [modeRow, idleRow] = readDetailsView(chatAt(LARGE_CONTEXT)).settings;

  expect(modeRow?.options.map((option) => option.hotkey)).toEqual(["1", "2", "3"]);
  expect(idleRow?.options.map((option) => option.hotkey)).toEqual(["i"]);
});

test("the chosen setting is the saved mode's action, or none before a choice", () => {
  const chosenOf = (mode: MayBeNull<AutoCompactMode>) => {
    const settings = {
      mode,
      isIdleCompactOn: false,
    };

    return readDetailsView(chatAt(LARGE_CONTEXT, { settings })).settings[0]?.chosen;
  };

  expect(chosenOf(null)).toBeNull();
  expect(chosenOf(AUTO_COMPACT_MODES.OFF)).toBe(DETAILS_ACTIONS.MODE_OFF);
  expect(chosenOf(AUTO_COMPACT_MODES.ASK)).toBe(DETAILS_ACTIONS.MODE_ASK);
  expect(chosenOf(AUTO_COMPACT_MODES.AUTO)).toBe(DETAILS_ACTIONS.MODE_AUTO);
});
