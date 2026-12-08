import { expect, test } from "claude-code/testing";
import type { Engine } from "claude-code/testing";

import { CACHE_LIFETIMES } from "../../constants/price.constants";
import { EMPTY_PARTS } from "../../constants/prompt.constants";
import { RECENT_COMPACTED_SIZES_KEY, RECENT_REQUEST_COUNTS_KEY, SETTINGS_KEY } from "../../constants/store.constants";
import { MODE_SETTING_LABEL, NOT_CHOSEN_OPTION } from "../../constants/view.constants";
import { FAKE_SESSION, SUMMARY, fakeChat, keptTrackingOf, sendPrompt, sendRequest } from "../../utils/chat.test.utils";
import { mountDetails } from "../../utils/details.test.utils";
import { toCompactedSizes, toKeptCache, toKeptDollars, toPrompts, toTurn } from "../../utils/kept.utils";
import { expectDollars } from "../../utils/money.test.utils";
import { partsDollars } from "../../utils/price.utils";
import type { FakeChat } from "../../types/chat.test.types";
import type { MayBeUndefined } from "../../types/common.types";
import type { CheckRecord, PromptRecord, Tracking } from "../../types/state.types";

const MODEL = "claude-fable-5-2";
const LARGE_CONTEXT = 400000;
const READ_AT_LARGE_CONTEXT = 0.08;
const KEPT_PROMPT = {
  text: "Rename the parser's entry point",
  requests: 2,
  dollars: 0.16,
};
const FIRST_COMPACTED_SIZES = {
  contextTokens: 100000,
  writtenTokens: 75000,
};
const EXTRA_AT_LARGE_CONTEXT = 0.06;

const largeChat = (): FakeChat => ({
  model: MODEL,
  tokens: LARGE_CONTEXT,
  keptBefore: {},
  kept: {},
});

const startSession = async ($: Engine): Promise<void> => {
  await $.session.start({ cwd: "/", surface: "vscode", isInteractive: true });
};

const keptPrompts = (chat: FakeChat): PromptRecord[] => {
  return toPrompts(chat.kept.promptLog?.value);
};

const keptTexts = (chat: FakeChat): string[] => {
  return keptPrompts(chat).map((prompt) => prompt.text);
};

const keptCarried = (chat: FakeChat): number => {
  return toKeptDollars(chat.kept.carriedDollars?.value);
};

const measuredLargeChat = (): FakeChat => ({
  ...largeChat(),
  keptBefore: {
    compactedSizes: FIRST_COMPACTED_SIZES,
  },
});

const keysWrittenWithLasts = (chat: FakeChat): string[] => {
  return Object.keys(chat.kept)
    .filter((key) => chat.kept[key]?.hasLasts === true)
    .sort();
};

test("two prompts give two rows with their request counts and dollars, kept with the chat", async ($, on) => {
  const chat = largeChat();

  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "one", "Rename the parser's entry point", 2);
  await sendPrompt($, "two", "Now update the README");

  const prompts = keptPrompts(chat);

  expect(keptTexts(chat)).toEqual(["Rename the parser's entry point", "Now update the README"]);
  expect(prompts.map((prompt) => prompt.requests)).toEqual([2, 1]);
  expectDollars(prompts[0]?.dollars ?? Number.NaN, 2 * READ_AT_LARGE_CONTEXT);
  expectDollars(prompts[1]?.dollars ?? Number.NaN, READ_AT_LARGE_CONTEXT);
  expect(keysWrittenWithLasts(chat)).toEqual(["cache", "carriedDollars", "promptLog"]);
});

test("a turn of two requests keeps the sums of their cost parts, which add up to its dollars", async ($, on) => {
  const chat = largeChat();

  chat.writtenTokens = 10000;
  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "one", "Rename the parser's entry point", 2);

  const [prompt] = keptPrompts(chat);
  const parts = prompt?.parts ?? EMPTY_PARTS;

  expect(prompt?.parts).not.toBeNull();
  expectDollars(parts.cacheRead, 2 * 0.078);
  expectDollars(parts.cacheWrite, 2 * 0.16);
  expectDollars(parts.output, 0);
  expectDollars(parts.input, 0);
  expectDollars(prompt?.dollars ?? Number.NaN, partsDollars(parts));
});

test("a model with no price keeps a prompt with four parts of zero", async ($, on) => {
  const chat = {
    ...largeChat(),
    model: "made-up-model-9",
  };

  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "one", "Rename the parser's entry point", 2);

  const [prompt] = keptPrompts(chat);

  expect(prompt?.requests).toBe(2);
  expect(prompt?.dollars).toBe(0);
  expect(prompt?.parts).toEqual(EMPTY_PARTS);
});

test("a running turn of the old shape counts on with no parts after a reload of the mod", async ($, on) => {
  const chat = largeChat();

  chat.keptBefore.runningTurn = {
    text: KEPT_PROMPT.text,
    requests: 1,
    dollars: READ_AT_LARGE_CONTEXT,
  };
  fakeChat(on, chat);
  await startSession($);
  await sendRequest($, "one", 1);
  await $.turn.complete({ turnId: "one", answer: "", durationMs: 1, isAborted: false, reason: "answer" });

  const [prompt] = keptPrompts(chat);

  expect(keptTexts(chat)).toEqual([KEPT_PROMPT.text]);
  expect(prompt?.requests).toBe(2);
  expectDollars(prompt?.dollars ?? Number.NaN, 2 * READ_AT_LARGE_CONTEXT);
  expect(prompt?.parts).toBeNull();
});

test("a running turn of a wrong shape is read as no turn, so it adds no row", async ($, on) => {
  const chat = largeChat();

  chat.keptBefore.runningTurn = {
    text: KEPT_PROMPT.text,
    requests: "3",
    dollars: READ_AT_LARGE_CONTEXT,
  };
  fakeChat(on, chat);
  await startSession($);
  await $.turn.complete({ turnId: "one", answer: "", durationMs: 1, isAborted: false, reason: "answer" });

  expect(chat.kept.promptLog).toBeUndefined();
});

test("a subagent's turn and request are not counted in the prompt that started it", async ($, on) => {
  const chat = largeChat();

  fakeChat(on, chat);
  await startSession($);
  await $.turn.start({ turnId: "main", text: "Delegate the search" });
  await sendRequest($, "main", 0);
  await $.turn.start({ turnId: "sub", text: "Search the repository", agentId: "made-up-agent" });
  await sendRequest($, "sub", 0, "made-up-agent");
  await sendRequest($, "sub", 1, "made-up-agent");
  await $.turn.complete({
    turnId: "sub",
    answer: "",
    durationMs: 1,
    isAborted: false,
    reason: "answer",
    agentId: "made-up-agent",
  });
  await $.turn.complete({ turnId: "main", answer: "", durationMs: 1, isAborted: false, reason: "answer" });

  const prompts = keptPrompts(chat);

  expect(keptTexts(chat)).toEqual(["Delegate the search"]);
  expect(prompts.map((prompt) => prompt.requests)).toEqual([1]);
  expectDollars(prompts[0]?.dollars ?? Number.NaN, READ_AT_LARGE_CONTEXT);
});

test("a turn with no request adds no row", async ($, on) => {
  const chat = largeChat();

  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "one", "Rename the parser's entry point");
  await sendPrompt($, "empty", "Cancelled before any request", 0);

  expect(keptTexts(chat)).toEqual(["Rename the parser's entry point"]);
  expect(JSON.stringify(chat.kept.promptLog)).not.toContain("Cancelled");
});

test(
  "without the prompt text, an agent's notice still folds into the prompt before it",
  { options: { keepPromptText: false } },
  async ($, on) => {
    const chat = largeChat();

    fakeChat(on, chat);
    await startSession($);
    await sendPrompt($, "typed", "A made-up secret plan");
    await sendPrompt($, "notice", "<task-notification>The build in the background finished.</task-notification>", 2);

    const prompts = keptPrompts(chat);

    expect(keptTexts(chat)).toEqual([""]);
    expect(prompts.map((prompt) => prompt.requests)).toEqual([3]);
    expectDollars(prompts[0]?.dollars ?? Number.NaN, 3 * READ_AT_LARGE_CONTEXT);
  },
);

test("a compaction empties the log, and only the next request measures the compacted sizes", async ($, on) => {
  const chat = largeChat();

  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "one", "Rename the parser's entry point");
  await sendPrompt($, "two", "Now update the README");
  await $.session.compact({ trigger: "manual", messages: SUMMARY });

  expect(chat.kept.promptLog).toEqual({ value: [], hasLasts: true });
  expect(chat.kept.isAwaitingCompactedSize).toEqual({ value: true, hasLasts: true });

  chat.tokens = FIRST_COMPACTED_SIZES.contextTokens;
  chat.writtenTokens = FIRST_COMPACTED_SIZES.writtenTokens;
  await sendPrompt($, "three", "Carry on");

  expect(toCompactedSizes(chat.kept.compactedSizes?.value)).toEqual(FIRST_COMPACTED_SIZES);
  expect(chat.kept.isAwaitingCompactedSize).toEqual({ value: false, hasLasts: true });

  chat.tokens = 120000;
  chat.writtenTokens = 5000;
  await sendPrompt($, "four", "And the tests");

  expect(toCompactedSizes(chat.kept.compactedSizes?.value)).toEqual(FIRST_COMPACTED_SIZES);
  expect(keptTexts(chat)).toEqual(["Carry on", "And the tests"]);
  expectDollars(keptPrompts(chat)[0]?.dollars ?? Number.NaN, 0.005 + 1.2);
  expect(keysWrittenWithLasts(chat)).toEqual([
    "cache",
    "carriedDollars",
    "compactedSizes",
    "isAwaitingCompactedSize",
    "promptLog",
  ]);
});

test("a compaction between turns clears the running turn, and one inside a turn keeps its requests", async ($, on) => {
  const chat = largeChat();
  const runningRequests = (): number => toTurn(chat.kept.runningTurn?.value).requests;

  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "one", "go", 2);

  expect(runningRequests()).toBe(2);

  await $.session.compact({ trigger: "manual", messages: SUMMARY });

  expect(runningRequests()).toBe(0);

  await $.turn.start({ turnId: "two", text: "go on" });
  await sendRequest($, "two", 0);
  await $.session.compact({ trigger: "auto", messages: SUMMARY });

  expect(runningRequests()).toBe(1);
});

test("a precompute, a skipped compaction and a subagent's compaction leave the log and the sizes", async ($, on) => {
  const chat = largeChat();

  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "one", "Rename the parser's entry point");
  await $.session.compact({ trigger: "precompute", messages: SUMMARY });
  await $.session.compact({ trigger: "auto", agentId: "made-up-agent", messages: SUMMARY });
  chat.isCompactSkipped = true;
  await $.session.compact({ trigger: "manual", messages: SUMMARY });
  await sendPrompt($, "two", "Now update the README");

  expect(keptTexts(chat)).toEqual(["Rename the parser's entry point", "Now update the README"]);
  expect(chat.kept.isAwaitingCompactedSize).toBeUndefined();
  expect(chat.kept.compactedSizes).toBeUndefined();
});

test("a kept log that comes back with a broken row keeps only its valid row", async ($, on) => {
  const chat = largeChat();
  const zeroRequests = {
    ...KEPT_PROMPT,
    text: "A row with no request",
    requests: 0,
  };

  chat.keptBefore.promptLog = [KEPT_PROMPT, zeroRequests];
  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "three", "Carry on");

  expect(keptTexts(chat)).toEqual([KEPT_PROMPT.text, "Carry on"]);
  expect(JSON.stringify(chat.kept.promptLog)).not.toContain(zeroRequests.text);
});

test("a kept wait for the compacted size that comes back as true is measured by the next request", async ($, on) => {
  const chat = largeChat();

  chat.keptBefore.isAwaitingCompactedSize = true;
  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "one", "Carry on");

  expect(toCompactedSizes(chat.kept.compactedSizes?.value)).toEqual({
    contextTokens: LARGE_CONTEXT,
    writtenTokens: 0,
  });
});

test("a kept wait for the compacted size that comes back as text is no wait", async ($, on) => {
  const chat = largeChat();

  chat.keptBefore.isAwaitingCompactedSize = "true";
  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "one", "Carry on");

  expect(chat.kept.compactedSizes).toBeUndefined();
});

test("a swap the engine refuses writes nothing", async ($, on) => {
  const chat = largeChat();

  fakeChat(on, chat);
  on("session.load", () => ({ skip: "made-up reason" }));
  await $.session.load({ messages: [] });

  expect(chat.kept).toEqual({});
});

test("starting a chat writes its plain values and no kept value", async ($, on) => {
  const chat = largeChat();

  fakeChat(on, chat);
  await startSession($);

  expect(Object.keys(chat.kept).sort()).toEqual([
    "context",
    "fixedPartTokens",
    "isCacheMeasured",
    "isCompacting",
    "model",
    "now",
    "options",
    "recentCompactedSizes",
    "recentRequestCounts",
    "settings",
  ]);
  expect(keysWrittenWithLasts(chat)).toEqual([]);
});

test("every write of the cache reading is kept with the chat", async ($, on) => {
  const chat = largeChat();
  const reading = {
    isWarm: true,
    expiresAt: 5000000000,
    ttl: CACHE_LIFETIMES.ONE_HOUR,
  };

  chat.promptCache = reading;
  fakeChat(on, chat);
  on("session.measure", (_, e) => ({ changed: e.changed }));
  await startSession($);

  expect(chat.kept.cache?.hasLasts).toBe(true);

  delete chat.kept.cache;
  await $.session.measure({
    context: {
      window: FAKE_SESSION.window,
      tokens: LARGE_CONTEXT,
    },
    rateLimits: [],
    promptCache: {
      ...reading,
      expiresAt: reading.expiresAt + 1,
    },
    changed: ["promptCache"],
  });

  expect(chat.kept.cache).toEqual({
    value: {
      lifetime: CACHE_LIFETIMES.ONE_HOUR,
      expiresAt: reading.expiresAt + 1,
      isWarm: true,
    },
    hasLasts: true,
  });
});

test("each request of the main chat reads the cache again before the turn ends, and a subagent's does not", async (
  $,
  on,
) => {
  const chat = largeChat();
  const reading = {
    isWarm: true,
    expiresAt: 5000000000,
    ttl: CACHE_LIFETIMES.ONE_HOUR,
  };
  const cacheExpiry = (): MayBeUndefined<number> => toKeptCache(chat.kept.cache?.value)?.expiresAt ?? undefined;

  chat.promptCache = reading;
  fakeChat(on, chat);
  await startSession($);
  await $.turn.start({ turnId: "one", text: "go" });

  chat.promptCache = {
    ...reading,
    expiresAt: reading.expiresAt + 180000,
  };
  await sendRequest($, "one", 0);

  expect(cacheExpiry()).toBe(reading.expiresAt + 180000);

  chat.promptCache = {
    ...reading,
    expiresAt: reading.expiresAt + 240000,
  };
  await sendRequest($, "one", 1, "agent-1");

  expect(cacheExpiry()).toBe(reading.expiresAt + 180000);
});

test("each request adds what it cost above a compacted chat to carried, kept with the chat", async ($, on) => {
  const chat = measuredLargeChat();

  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "one", "Rename the parser's entry point", 3);

  expectDollars(keptCarried(chat), 3 * EXTRA_AT_LARGE_CONTEXT);
  expect(chat.kept.carriedDollars?.hasLasts).toBe(true);
});

test("a request on another model adds at that model's price", async ($, on) => {
  const chat = measuredLargeChat();

  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "one", "Rename the parser's entry point");
  chat.model = "claude-fable-5";
  await sendPrompt($, "two", "Now update the README");

  expectDollars(keptCarried(chat), EXTRA_AT_LARGE_CONTEXT + 0.3);
});

test("with no size after a compact known, a request adds nothing to carried", async ($, on) => {
  const chat = largeChat();

  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "one", "Rename the parser's entry point");

  expect(keptCarried(chat)).toBe(0);
});

test("a compaction sets carried to 0, and the request that measures the new size adds nothing", async ($, on) => {
  const chat = measuredLargeChat();

  chat.keptBefore.carriedDollars = 0.6;
  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "one", "Rename the parser's entry point");
  await $.session.compact({ trigger: "manual", messages: SUMMARY });

  expect(chat.kept.carriedDollars).toEqual({ value: 0, hasLasts: true });

  chat.tokens = 120000;
  chat.writtenTokens = 90000;
  await sendPrompt($, "two", "Carry on");

  expect(chat.kept.carriedDollars).toEqual({ value: 0, hasLasts: true });
});

test("a resumed chat adds on top of its kept carried", async ($, on) => {
  const chat = measuredLargeChat();

  chat.keptBefore.carriedDollars = 0.6;
  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "one", "Carry on");

  expectDollars(keptCarried(chat), 0.6 + EXTRA_AT_LARGE_CONTEXT);
});

test("a kept carried kept as text adds on top of 0", async ($, on) => {
  const chat = measuredLargeChat();

  chat.keptBefore.carriedDollars = "0.6";
  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "one", "Carry on");

  expectDollars(keptCarried(chat), EXTRA_AT_LARGE_CONTEXT);
});

test("a kept carried below zero adds on top of 0", async ($, on) => {
  const chat = measuredLargeChat();

  chat.keptBefore.carriedDollars = -1;
  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "one", "Carry on");

  expectDollars(keptCarried(chat), EXTRA_AT_LARGE_CONTEXT);
});

test("25 prompts leave the last 20 request counts in the store and in the state", async ($, on) => {
  const chat = largeChat();
  const counts = Array.from({ length: 25 }, (_, index) => (index % 3) + 1);

  fakeChat(on, chat);
  await startSession($);

  for (const [index, count] of counts.entries()) {
    await sendPrompt($, `prompt-${index}`, `Step ${index}`, count);
  }

  expect(chat.store?.[RECENT_REQUEST_COUNTS_KEY]).toEqual(counts.slice(-20));
  expect(chat.kept.recentRequestCounts).toEqual({ value: counts.slice(-20), hasLasts: false });
});

test("an agent's turn adds its requests to the last count", async ($, on) => {
  const chat: FakeChat = {
    ...largeChat(),
    store: {
      [RECENT_REQUEST_COUNTS_KEY]: [4],
    },
  };

  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "typed", "Run the build in the background", 2);
  await sendPrompt($, "notice", "<task-notification>The build in the background finished.</task-notification>", 3);

  expect(chat.store?.[RECENT_REQUEST_COUNTS_KEY]).toEqual([4, 5]);
  expect(chat.kept.recentRequestCounts?.value).toEqual([4, 5]);
});

test("a chat starts with the stored counts that are counts", async ($, on) => {
  const chat: FakeChat = {
    ...largeChat(),
    store: {
      [RECENT_REQUEST_COUNTS_KEY]: [3, "x", -1, 4],
    },
  };

  fakeChat(on, chat);
  await startSession($);

  expect(chat.kept.recentRequestCounts).toEqual({ value: [3, 4], hasLasts: false });
});

test("after a compaction, the next request adds its size to the recent compacted sizes", async ($, on) => {
  const chat: FakeChat = {
    ...largeChat(),
    store: {
      [RECENT_COMPACTED_SIZES_KEY]: [90000],
    },
  };

  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "one", "Rename the parser's entry point");
  await $.session.compact({ trigger: "manual", messages: SUMMARY });
  chat.tokens = FIRST_COMPACTED_SIZES.contextTokens;
  chat.writtenTokens = FIRST_COMPACTED_SIZES.writtenTokens;
  await sendPrompt($, "two", "Carry on");
  chat.tokens = 120000;
  await sendPrompt($, "three", "And the tests");

  expect(chat.store?.[RECENT_COMPACTED_SIZES_KEY]).toEqual([90000, FIRST_COMPACTED_SIZES.contextTokens]);
  expect(chat.kept.recentCompactedSizes).toEqual({
    value: [90000, FIRST_COMPACTED_SIZES.contextTokens],
    hasLasts: false,
  });
});

test("a chat starts with the stored compacted sizes that are sizes", async ($, on) => {
  const chat: FakeChat = {
    ...largeChat(),
    store: {
      [RECENT_COMPACTED_SIZES_KEY]: [90000, "x", -1, 110000],
    },
  };

  fakeChat(on, chat);
  await startSession($);

  expect(chat.kept.recentCompactedSizes).toEqual({ value: [90000, 110000], hasLasts: false });
});

test("a precompute of the main conversation is marked until the next request", async ($, on) => {
  const chat = largeChat();

  fakeChat(on, chat);
  await startSession($);
  await $.session.compact({ trigger: "precompute", agentId: "made-up-agent", messages: SUMMARY });
  chat.isCompactSkipped = true;
  await $.session.compact({ trigger: "precompute", messages: SUMMARY });

  expect(chat.kept.isPrecomputedSinceRequest).toBeUndefined();

  chat.isCompactSkipped = false;
  await $.session.compact({ trigger: "precompute", messages: SUMMARY });

  expect(chat.kept.isPrecomputedSinceRequest).toEqual({ value: true, hasLasts: false });

  await sendPrompt($, "one", "Carry on");

  expect(chat.kept.isPrecomputedSinceRequest).toEqual({ value: false, hasLasts: false });
});

test("a subagent's request leaves the mark of a precompute", async ($, on) => {
  const chat = largeChat();

  fakeChat(on, chat);
  await startSession($);
  await $.session.compact({ trigger: "precompute", messages: SUMMARY });
  await sendRequest($, "sub", 0, "made-up-agent");

  expect(chat.kept.isPrecomputedSinceRequest).toEqual({ value: true, hasLasts: false });
});

const measureWindow = async ($: Engine, window: number): Promise<void> => {
  await $.session.measure({
    context: {
      window,
      tokens: LARGE_CONTEXT,
    },
    rateLimits: [],
    changed: ["context"],
  });
};

test("a chat that starts with an auto-compact threshold in the breakdown writes it to the state", async ($, on) => {
  const chat: FakeChat = {
    ...largeChat(),
    autoCompactAt: 967000,
  };

  fakeChat(on, chat);
  await startSession($);

  expect(chat.kept.context?.value).toMatchObject({
    tokens: LARGE_CONTEXT,
    isEstimated: false,
    autoCompact: {
      atTokens: 967000,
      windowTokens: FAKE_SESSION.window,
    },
  });
});

test("a measure with a new window reads the auto-compact threshold once, and one with the same window does not", async (
  $,
  on,
) => {
  const chat = largeChat();

  fakeChat(on, chat);
  on("session.measure", (_, e) => ({ changed: e.changed }));
  await startSession($);
  chat.autoCompactAt = 367000;

  const readsAtStart = chat.usageReads ?? 0;

  await measureWindow($, FAKE_SESSION.window);

  expect(chat.usageReads).toBe(readsAtStart);

  await measureWindow($, 400000);

  expect(chat.usageReads).toBe(readsAtStart + 1);
  expect(chat.kept.context?.value).toMatchObject({
    window: 400000,
    autoCompact: {
      atTokens: 367000,
      windowTokens: FAKE_SESSION.window,
    },
  });

  await measureWindow($, 400000);

  expect(chat.usageReads).toBe(readsAtStart + 1);
});

test("auto-compact turned off between turns leaves no reading after the next finished prompt", async ($, on) => {
  const chat: FakeChat = {
    ...largeChat(),
    autoCompactAt: 967000,
  };

  fakeChat(on, chat);
  await startSession($);
  chat.autoCompactAt = undefined;
  await sendPrompt($, "one", "Rename the parser's entry point");

  expect(chat.kept.context?.value).toMatchObject({ autoCompact: null });
});

test("auto-compact turned on between turns is read after the next finished turn, even one with no request", async (
  $,
  on,
) => {
  const chat = largeChat();

  fakeChat(on, chat);
  await startSession($);
  chat.autoCompactAt = 967000;
  await sendPrompt($, "one", "Rename the parser's entry point", 0);

  expect(chat.kept.context?.value).toMatchObject({
    autoCompact: {
      atTokens: 967000,
      windowTokens: FAKE_SESSION.window,
    },
  });
});

test("a chat starts with the stored settings", async ($, on) => {
  const chat: FakeChat = {
    ...largeChat(),
    store: {
      [SETTINGS_KEY]: { isIdleCompactOn: true },
    },
  };

  fakeChat(on, chat);
  await startSession($);

  expect(chat.kept.settings).toEqual({
    value: {
      mode: null,
      isIdleCompactOn: true,
    },
    hasLasts: false,
  });
});

test("stored settings of a wrong shape give the defaults", async ($, on) => {
  const chat: FakeChat = {
    ...largeChat(),
    store: {
      [SETTINGS_KEY]: { isIdleCompactOn: "yes" },
    },
  };

  fakeChat(on, chat);
  await startSession($);

  expect(chat.kept.settings?.value).toEqual({
    mode: null,
    isIdleCompactOn: false,
  });
});

test("a store read of the settings that is refused gives the defaults", async ($, on) => {
  const chat = largeChat();

  on("store.get", { key: SETTINGS_KEY }, () => ({ deny: "the store cannot be read" }));
  fakeChat(on, chat);
  await startSession($);

  const pane = await mountDetails($, "vscode");

  expect(chat.kept.settings).toBeUndefined();
  expect((await pane.find({ type: "Select", key: MODE_SETTING_LABEL }))?.props.value).toBe(NOT_CHOSEN_OPTION.value);
  expect(await pane.find({ type: "Button", text: "Compact 2 minutes before the cache expires" })).toBeDefined();
  await pane.unmount();
});

test("settings changed in another chat are read again when a prompt finishes", async ($, on) => {
  const chat = largeChat();
  let stored = { isIdleCompactOn: false };

  on("store.get", { key: SETTINGS_KEY }, () => ({ value: stored }));
  fakeChat(on, chat);
  await startSession($);
  stored = { isIdleCompactOn: true };
  await sendPrompt($, "one", "Rename the parser's entry point", 0);

  expect(chat.kept.settings?.value).toEqual({
    mode: null,
    isIdleCompactOn: true,
  });
});

const OPEN_CHECK: CheckRecord = {
  waitMs: 1400,
  estimateWaitMs: 800,
  estimate: 5,
  actualRequests: null,
};
const SAVING_TRACKING: Tracking = {
  checks: [],
  checkCount: 0,
  checkDollars: 0,
  compactionCount: 1,
  compactionDollars: 1.68,
  avoidedDollars: 0.6,
  savingFromTokens: LARGE_CONTEXT,
  savingCacheExpiresAt: null,
};

test("the mod's compaction through the hook is counted once, priced from the engine's usage", async ($, on) => {
  const chat: FakeChat = {
    ...largeChat(),
    compactTokensAfter: 100000,
    compactUsage: {
      input_tokens: 0,
      output_tokens: 5000,
      cache_read_input_tokens: LARGE_CONTEXT,
      cache_creation_input_tokens: 0,
    },
  };

  fakeChat(on, chat);
  await startSession($);
  chat.keptBefore.isCompacting = true;
  await $.session.compact({ trigger: "manual", messages: SUMMARY });

  expect(keptTrackingOf(chat).compactionCount).toBe(1);
  expectDollars(keptTrackingOf(chat).compactionDollars, READ_AT_LARGE_CONTEXT + 0.2);
  expect(keptTrackingOf(chat).savingFromTokens).toBe(LARGE_CONTEXT);
  expect(chat.kept.tracking?.hasLasts).toBe(true);
  expect(chat.kept.promptLog).toEqual({ value: [], hasLasts: true });
});

test("the mod's compaction on a model with no price is counted at 0 dollars", async ($, on) => {
  const chat: FakeChat = {
    ...largeChat(),
    model: "made-up-model-1",
  };

  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "one", "Rename the parser's entry point");
  chat.keptBefore.isCompacting = true;
  await $.session.compact({ trigger: "manual", messages: SUMMARY });

  expect(keptTrackingOf(chat).compactionCount).toBe(1);
  expect(keptTrackingOf(chat).compactionDollars).toBe(0);
});

test("a compaction that is not the mod's stops the counting, and a precompute does not", async ($, on) => {
  const chat = measuredLargeChat();

  chat.keptBefore.tracking = SAVING_TRACKING;
  fakeChat(on, chat);
  await startSession($);
  await $.session.compact({ trigger: "precompute", messages: SUMMARY });

  expect(chat.kept.tracking).toBeUndefined();

  await $.session.compact({ trigger: "auto", messages: SUMMARY });

  expect(keptTrackingOf(chat)).toEqual({
    ...SAVING_TRACKING,
    savingFromTokens: null,
  });
  expect(chat.kept.tracking?.hasLasts).toBe(true);

  chat.tokens = 100000;
  chat.writtenTokens = 75000;
  await sendPrompt($, "after", "Carry on");

  expect(keptTrackingOf(chat)).toEqual({
    ...SAVING_TRACKING,
    savingFromTokens: null,
  });
});

test("a request while saving adds the read it avoided, never below zero", async ($, on) => {
  const chat = measuredLargeChat();

  chat.keptBefore.tracking = SAVING_TRACKING;
  chat.tokens = 100000;
  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "one", "Rename the parser's entry point");

  expectDollars(keptTrackingOf(chat).avoidedDollars, 0.6 + 0.06);
  expect(chat.kept.tracking?.hasLasts).toBe(true);

  chat.tokens = 500000;
  await sendPrompt($, "two", "Now update the README");

  expectDollars(keptTrackingOf(chat).avoidedDollars, 0.6 + 0.06);
  expectDollars(keptTrackingOf(chat).compactionDollars, 1.68);
});

test("the read avoided is priced at each size's own price", async ($, on) => {
  const chat: FakeChat = {
    ...measuredLargeChat(),
    model: "claude-haiku-5-5",
    tokens: 50000,
  };

  chat.keptBefore.tracking = SAVING_TRACKING;
  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "one", "Rename the parser's entry point");

  expectDollars(keptTrackingOf(chat).avoidedDollars, 0.6 + (LARGE_CONTEXT * 0.05 - 50000 * 0.01) / 1000000);
});

test("the rewrite a cold return spared is priced at the size before's own price and the cache's lifetime", async (
  $,
  on,
) => {
  const chat: FakeChat = {
    ...largeChat(),
    model: "claude-haiku-5-5",
    tokens: 50000,
    promptCache: {
      isWarm: false,
      expiresAt: FAKE_SESSION.now,
      ttl: CACHE_LIFETIMES.FIVE_MINUTES,
    },
    keptBefore: {
      isAwaitingCompactedSize: true,
      tracking: {
        ...SAVING_TRACKING,
        savingCacheExpiresAt: FAKE_SESSION.now,
      },
    },
  };

  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "back", "Carry on");

  expectDollars(keptTrackingOf(chat).avoidedDollars, 0.6 + (LARGE_CONTEXT * 0.5 * 1.25) / 1000000);
});

test("a typed prompt's turn fills the open check with its requests, and an agent's turn does not", async ($, on) => {
  const chat = largeChat();

  chat.keptBefore.tracking = {
    ...SAVING_TRACKING,
    checks: [OPEN_CHECK],
    checkCount: 1,
    savingFromTokens: null,
  };
  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "notice", "<task-notification>The build in the background finished.</task-notification>", 2);

  expect(chat.kept.tracking).toBeUndefined();

  await sendPrompt($, "typed", "Rename the parser's entry point", 3);

  expect(keptTrackingOf(chat).checks).toEqual([
    {
      ...OPEN_CHECK,
      actualRequests: 3,
    },
  ]);
  expect(chat.kept.tracking?.hasLasts).toBe(true);

  await sendPrompt($, "next", "Now update the README", 4);

  expect(keptTrackingOf(chat).checks[0]?.actualRequests).toBe(3);
});
