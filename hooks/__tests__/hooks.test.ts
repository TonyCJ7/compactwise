import { expect, test } from "claude-code/testing";
import type { Engine } from "claude-code/testing";

import { CACHE_LIFETIMES } from "../../constants/price.constants";
import { FAKE_SESSION, SUMMARY, fakeChat, sendPrompt, sendRequest } from "../../utils/chat.test.utils";
import { toCompactedSizes, toPrompts } from "../../utils/kept.utils";
import { expectDollars } from "../../utils/money.test.utils";
import type { FakeChat } from "../../types/chat.test.types";
import type { PromptRecord } from "../../types/state.types";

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
  expect(keysWrittenWithLasts(chat)).toEqual(["promptLog"]);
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
  expect(keysWrittenWithLasts(chat)).toEqual(["compactedSizes", "isAwaitingCompactedSize", "promptLog"]);
});

test("a precompute, a skipped compaction and a subagent's compaction change nothing", async ($, on) => {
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
    "model",
    "now",
    "options",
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
