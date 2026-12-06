import { expect, mock, test } from "claude-code/testing";
import type { Engine } from "claude-code/testing";
import type { On, SessionPromptCache } from "claude-code";

import { MINUTE_MS } from "../../constants/cache.constants";
import { COMPACT_INSTRUCTIONS, COMPACT_KINDS } from "../../constants/compact.constants";
import { CACHE_LIFETIMES } from "../../constants/price.constants";
import { RECENT_COMPACTED_SIZES_KEY, SETTINGS_KEY } from "../../constants/store.constants";
import type { FakeChat } from "../../types/chat.test.types";
import type { ModSettings } from "../../types/state.types";
import {
  FAKE_SESSION,
  SUMMARY,
  fakeChat,
  keptTrackingOf,
  recordToasts,
  sendPrompt,
  startSession,
} from "../chat.test.utils";
import { expectDollars } from "../money.test.utils";

const EXPIRES_AT = FAKE_SESSION.now + 60 * MINUTE_MS;
const FIRES_AFTER_MS = 58 * MINUTE_MS;
const COMPACT_MS = 1000;
const SWITCH_ON: ModSettings = {
  mode: null,
  isIdleCompactOn: true,
};
const SWITCH_OFF: ModSettings = {
  mode: null,
  isIdleCompactOn: false,
};

const cacheExpiringAt = (expiresAt: number): SessionPromptCache => ({
  isWarm: true,
  expiresAt,
  ttl: CACHE_LIFETIMES.ONE_HOUR,
});

const idleChat = (on: On, settings: ModSettings): FakeChat => ({
  model: "claude-fable-5-2",
  tokens: 400000,
  promptCache: cacheExpiringAt(EXPIRES_AT),
  clock: mock.clock(on, { now: FAKE_SESSION.now }),
  store: {
    [SETTINGS_KEY]: settings,
    [RECENT_COMPACTED_SIZES_KEY]: [100000],
  },
  keptBefore: {
    compactedSizes: {
      contextTokens: 100000,
      writtenTokens: 75000,
    },
  },
  kept: {},
});

const idleCompactsOf = (chat: FakeChat): number => {
  return (chat.compactInstructions ?? [])
    .filter((instructions) => instructions === COMPACT_INSTRUCTIONS[COMPACT_KINDS.IDLE])
    .length;
};

const answerMeasures = (on: On): void => {
  on("session.measure", (_, e) => ({ changed: e.changed }));
};

const measureCacheExpiringAt = async ($: Engine, chat: FakeChat, expiresAt: number): Promise<void> => {
  chat.promptCache = cacheExpiringAt(expiresAt);
  await $.session.measure({
    context: {
      window: FAKE_SESSION.window,
      tokens: 400000,
    },
    rateLimits: [],
    promptCache: chat.promptCache,
    changed: ["promptCache"],
  });
};

test("with the switch on, a large chat is compacted once, 2 minutes before the one-hour cache expires", async (
  $,
  on,
) => {
  const chat = idleChat(on, SWITCH_ON);

  fakeChat(on, chat);
  await startSession($);
  await chat.clock?.advance(FIRES_AFTER_MS - 1);

  expect(idleCompactsOf(chat)).toBe(0);

  await chat.clock?.advance(1);

  expect(idleCompactsOf(chat)).toBe(1);
});

test("with the switch off, nothing is compacted", async ($, on) => {
  const chat = idleChat(on, SWITCH_OFF);

  fakeChat(on, chat);
  await startSession($);
  await chat.clock?.advance(FIRES_AFTER_MS);

  expect(idleCompactsOf(chat)).toBe(0);
});

test("the switch turned off in another chat is read from the store when the timer fires", async ($, on) => {
  const chat = idleChat(on, SWITCH_ON);
  let stored = SWITCH_ON;

  on("store.get", { key: SETTINGS_KEY }, () => ({ value: stored }));
  fakeChat(on, chat);
  await startSession($);

  expect(chat.kept.settings?.value).toEqual(SWITCH_ON);

  stored = SWITCH_OFF;
  await chat.clock?.advance(FIRES_AFTER_MS);

  expect(idleCompactsOf(chat)).toBe(0);
  expect(chat.kept.settings?.value).toEqual(SWITCH_OFF);
});

test("a store read refused when the timer fires keeps the switch this chat read last", async ($, on) => {
  const chat = idleChat(on, SWITCH_ON);
  let isReadable = true;

  on("store.get", { key: SETTINGS_KEY }, (_, e, next) => {
    return isReadable
      ? next(e)
      : { deny: "the store's lock is busy" };
  });
  fakeChat(on, chat);
  await startSession($);
  isReadable = false;
  await chat.clock?.advance(FIRES_AFTER_MS);

  expect(idleCompactsOf(chat)).toBe(1);
});

test("the switch turned on in another chat works without waiting for a request", async ($, on) => {
  const chat = idleChat(on, SWITCH_OFF);
  let stored = SWITCH_OFF;

  on("store.get", { key: SETTINGS_KEY }, () => ({ value: stored }));
  fakeChat(on, chat);
  await startSession($);
  stored = SWITCH_ON;
  await chat.clock?.advance(FIRES_AFTER_MS);

  expect(idleCompactsOf(chat)).toBe(1);
});

test("a turn that runs when the timer fires is not compacted", async ($, on) => {
  const chat = idleChat(on, SWITCH_ON);

  fakeChat(on, chat);
  await startSession($);
  await $.turn.start({ turnId: "running", text: "Rename the parser's entry point" });
  await chat.clock?.advance(FIRES_AFTER_MS);

  expect(idleCompactsOf(chat)).toBe(0);
});

test("Claude's own compaction at minute 54 leaves the timer nothing to do", async ($, on) => {
  const chat = idleChat(on, SWITCH_ON);

  fakeChat(on, chat);
  await startSession($);
  await chat.clock?.advance(54 * MINUTE_MS);
  await $.session.compact({ trigger: "auto", messages: SUMMARY });
  await chat.clock?.advance(4 * MINUTE_MS);

  expect(idleCompactsOf(chat)).toBe(0);
});

test("a precompute at minute 54 leaves the timer nothing to do", async ($, on) => {
  const chat = idleChat(on, SWITCH_ON);

  fakeChat(on, chat);
  await startSession($);
  await chat.clock?.advance(54 * MINUTE_MS);
  await $.session.compact({ trigger: "precompute", messages: SUMMARY });
  await chat.clock?.advance(4 * MINUTE_MS);

  expect(idleCompactsOf(chat)).toBe(0);
});

// The kit fires every timer on time, so the lateness is a settings read that answers after the cache expired.
test("a timer that checks after the cache expired does nothing", async ($, on) => {
  const chat = idleChat(on, SWITCH_ON);
  let isLate = false;

  on("store.get", { key: SETTINGS_KEY }, async () => {
    if (isLate) {
      await chat.clock?.sleep(2 * MINUTE_MS);
    }

    return { value: SWITCH_ON };
  });
  fakeChat(on, chat);
  await startSession($);
  isLate = true;
  await chat.clock?.advance(FIRES_AFTER_MS + 2 * MINUTE_MS);

  expect(idleCompactsOf(chat)).toBe(0);
});

test("a new expiry moves the timer: the old moment passes with no compact, the new one compacts once", async (
  $,
  on,
) => {
  const chat = idleChat(on, SWITCH_ON);

  answerMeasures(on);
  fakeChat(on, chat);
  await startSession($);
  await chat.clock?.advance(10 * MINUTE_MS);
  await measureCacheExpiringAt($, chat, EXPIRES_AT + 10 * MINUTE_MS);
  await chat.clock?.advance(FIRES_AFTER_MS - 10 * MINUTE_MS);

  expect(idleCompactsOf(chat)).toBe(0);

  await chat.clock?.advance(10 * MINUTE_MS);

  expect(idleCompactsOf(chat)).toBe(1);
});

test("after the idle compact, the timer of the new cache does not compact again", async ($, on) => {
  const chat = idleChat(on, SWITCH_ON);

  answerMeasures(on);
  fakeChat(on, chat);
  await startSession($);
  await chat.clock?.advance(FIRES_AFTER_MS);
  await measureCacheExpiringAt($, chat, EXPIRES_AT + FIRES_AFTER_MS);
  await chat.clock?.advance(FIRES_AFTER_MS);

  expect(idleCompactsOf(chat)).toBe(1);
});

test("a second start of the chat replaces the timer instead of adding one", async ($, on) => {
  const chat = idleChat(on, SWITCH_ON);

  fakeChat(on, chat);
  await startSession($);
  await startSession($);
  await chat.clock?.advance(FIRES_AFTER_MS);

  expect(idleCompactsOf(chat)).toBe(1);
});

test("an idle compact the engine skips is told in a toast", async ($, on) => {
  const chat: FakeChat = {
    ...idleChat(on, SWITCH_ON),
    isCompactSkipped: true,
  };
  const toasts = recordToasts(on);

  fakeChat(on, chat);
  await startSession($);
  await chat.clock?.advance(FIRES_AFTER_MS);

  expect(toasts).toEqual(["Compact was skipped: made-up reason."]);
});

const IDLE_COMPACT_DOLLARS = 0.48;
const FIRST_WRITE_DOLLARS = 1.2;
const READ_AVOIDED_DOLLARS = 0.06;
const REWRITE_AVOIDED_DOLLARS = 6.4;

const returnAfterIdleCompact = async ($: Engine, chat: FakeChat, returnAt: number): Promise<void> => {
  await startSession($);
  await chat.clock?.advance(FIRES_AFTER_MS);
  await chat.clock?.advance(returnAt - FAKE_SESSION.now - FIRES_AFTER_MS);
  chat.tokens = 100000;
  chat.writtenTokens = 75000;
  await sendPrompt($, "back", "Carry on");
};

test("a return once the old chat's cache expired counts the rewrite the idle compact spared, then the reads", async (
  $,
  on,
) => {
  const chat = idleChat(on, SWITCH_ON);

  fakeChat(on, chat);
  await returnAfterIdleCompact($, chat, EXPIRES_AT);

  expect(idleCompactsOf(chat)).toBe(1);
  expectDollars(keptTrackingOf(chat).avoidedDollars, REWRITE_AVOIDED_DOLLARS);
  expectDollars(keptTrackingOf(chat).compactionDollars, IDLE_COMPACT_DOLLARS + FIRST_WRITE_DOLLARS);

  chat.writtenTokens = 2000;
  await sendPrompt($, "later", "And the tests");

  expectDollars(keptTrackingOf(chat).avoidedDollars, REWRITE_AVOIDED_DOLLARS + READ_AVOIDED_DOLLARS);
  expectDollars(keptTrackingOf(chat).compactionDollars, IDLE_COMPACT_DOLLARS + FIRST_WRITE_DOLLARS);
});

test("a return one millisecond before the old chat's cache expires counts the read avoided only", async ($, on) => {
  const chat = idleChat(on, SWITCH_ON);

  fakeChat(on, chat);
  await returnAfterIdleCompact($, chat, EXPIRES_AT - 1);

  expect(idleCompactsOf(chat)).toBe(1);
  expectDollars(keptTrackingOf(chat).avoidedDollars, READ_AVOIDED_DOLLARS);
  expectDollars(keptTrackingOf(chat).compactionDollars, IDLE_COMPACT_DOLLARS + FIRST_WRITE_DOLLARS);
});

test("a new cache reading while the idle compact runs leaves the expiry read before it, so the return is cold", async (
  $,
  on,
) => {
  const chat: FakeChat = {
    ...idleChat(on, SWITCH_ON),
    compactMs: COMPACT_MS,
  };

  answerMeasures(on);
  fakeChat(on, chat);
  await startSession($);
  await chat.clock?.advance(FIRES_AFTER_MS + COMPACT_MS / 2);

  expect(idleCompactsOf(chat)).toBe(1);
  expect(chat.kept.tracking).toBeUndefined();

  await measureCacheExpiringAt($, chat, EXPIRES_AT + FIRES_AFTER_MS);
  await chat.clock?.advance(COMPACT_MS / 2);

  expect(keptTrackingOf(chat).savingCacheExpiresAt).toBe(EXPIRES_AT);

  await chat.clock?.advance(EXPIRES_AT - FAKE_SESSION.now - FIRES_AFTER_MS - COMPACT_MS);
  chat.tokens = 100000;
  chat.writtenTokens = 75000;
  await sendPrompt($, "back", "Carry on");

  expectDollars(keptTrackingOf(chat).avoidedDollars, REWRITE_AVOIDED_DOLLARS);
});
