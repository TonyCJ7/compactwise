import { expect, mock, test } from "claude-code/testing";
import type { Engine } from "claude-code/testing";
import type { On } from "claude-code";

import { COMPACT_INSTRUCTIONS, COMPACT_KINDS, COMPACT_STATUSES } from "../../constants/compact.constants";
import { COMPACT_NOW_LABEL, COMPACTING_TEXT } from "../../constants/view.constants";
import type { FakeChat } from "../../types/chat.test.types";
import type { CompactOutcome, CompactStatus } from "../../types/compact.types";
import { mountBand } from "../band.test.utils";
import { FAKE_SESSION, fakeChat, sendPrompt } from "../chat.test.utils";
import { compactToastOf, instructionsFor, isHeadlessRefusal } from "../compact.utils";
import { toKeptDollars, toPrompts } from "../kept.utils";
import { expectDollars } from "../money.test.utils";

const PROBE_REFUSAL = "$.session.compact: not available in a headless (-p / SDK) session yet";
const KIT_REFUSAL = "HooksError: no implementation for session.compact";
const COMPACT_MS = 1000;
const OVERSPENT_DOLLARS = 2.52;
const COMPACT_NOW = { key: COMPACT_NOW_LABEL };

const overspentChat = (): FakeChat => ({
  model: "claude-fable-5-2",
  tokens: 400000,
  keptBefore: {
    compactedSizes: {
      contextTokens: 100000,
      writtenTokens: 75000,
    },
    carriedDollars: OVERSPENT_DOLLARS,
  },
  kept: {},
});

const waitingChat = (on: On): FakeChat => ({
  ...overspentChat(),
  compactMs: COMPACT_MS,
  clock: mock.clock(on, { now: FAKE_SESSION.now }),
});

const startSession = async ($: Engine): Promise<void> => {
  await $.session.start({ cwd: "/", surface: "terminal", isInteractive: true });
};

const recordToasts = (on: On): string[] => {
  const toasts: string[] = [];

  on("ui.toast", (_, e) => {
    toasts.push(e.text);

    return { value: undefined };
  });

  return toasts;
};

const recordCommands = (on: On): string[] => {
  const commands: string[] = [];

  on("command.run", (_, e) => {
    commands.push(e.command);

    return {};
  });

  return commands;
};

const outcomeOf = (status: CompactStatus, reason: string): CompactOutcome => ({
  status,
  reason,
  tokensBefore: null,
  tokensAfter: null,
  usage: null,
});

test("only an error whose text holds the word headless is the headless refusal", () => {
  expect(isHeadlessRefusal(new Error(PROBE_REFUSAL))).toBe(true);
  expect(isHeadlessRefusal(new Error(KIT_REFUSAL))).toBe(false);
  expect(isHeadlessRefusal(new Error("headlessly"))).toBe(false);
  expect(isHeadlessRefusal(PROBE_REFUSAL)).toBe(false);
  expect(isHeadlessRefusal(undefined)).toBe(false);
});

test("the instructions before a prompt carry the prompt, and the others carry none", () => {
  const beforePrompt = instructionsFor(COMPACT_KINDS.BEFORE_PROMPT, "add a test");

  expect(beforePrompt).toContain(COMPACT_INSTRUCTIONS[COMPACT_KINDS.BEFORE_PROMPT]);
  expect(beforePrompt).toContain("add a test");
  expect(instructionsFor(COMPACT_KINDS.BEFORE_PROMPT)).toBe(COMPACT_INSTRUCTIONS[COMPACT_KINDS.BEFORE_PROMPT]);
  expect(instructionsFor(COMPACT_KINDS.NOW, "add a test")).toBe(COMPACT_INSTRUCTIONS[COMPACT_KINDS.NOW]);
  expect(instructionsFor(COMPACT_KINDS.IDLE)).toBe(COMPACT_INSTRUCTIONS[COMPACT_KINDS.IDLE]);
});

test("a skipped or failed compact is told in one sentence, and a done one is not told", () => {
  expect(compactToastOf(outcomeOf(COMPACT_STATUSES.SKIPPED, "made-up reason"))).toBe(
    "Compact was skipped: made-up reason.",
  );
  expect(compactToastOf(outcomeOf(COMPACT_STATUSES.FAILED, "Claude is still working"))).toBe(
    "Compact failed: Claude is still working.",
  );
  expect(compactToastOf(outcomeOf(COMPACT_STATUSES.FAILED, "The engine said no."))).toBe(
    "Compact failed: The engine said no.",
  );
  expect(compactToastOf({
    ...outcomeOf(COMPACT_STATUSES.DONE, ""),
    reason: null,
  })).toBeNull();
});

test("a compact from \"Compact now\" that is done empties the log and sets carried to 0", async ($, on) => {
  const chat = overspentChat();
  const toasts = recordToasts(on);

  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "one", "Rename the parser's entry point");

  const band = await mountBand($, "terminal");

  await band.press(COMPACT_NOW);
  await band.unmount();

  expect(chat.compactInstructions).toEqual([COMPACT_INSTRUCTIONS[COMPACT_KINDS.NOW]]);
  expect(chat.kept.promptLog).toEqual({ value: [], hasLasts: true });
  expect(chat.kept.carriedDollars).toEqual({ value: 0, hasLasts: true });
  expect(chat.kept.isCompacting?.value).toBe(false);
  expect(toasts).toEqual([]);
});

test("a skipped compact changes nothing and says why", async ($, on) => {
  const chat: FakeChat = {
    ...overspentChat(),
    isCompactSkipped: true,
  };
  const toasts = recordToasts(on);

  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "one", "Rename the parser's entry point");

  const band = await mountBand($, "terminal");

  await band.press(COMPACT_NOW);
  await band.unmount();

  expect(chat.compactInstructions).toHaveLength(1);
  expect(toPrompts(chat.kept.promptLog?.value).map((prompt) => prompt.text)).toEqual([
    "Rename the parser's entry point",
  ]);
  expectDollars(toKeptDollars(chat.kept.carriedDollars?.value), OVERSPENT_DOLLARS + 0.06);
  expect(chat.kept.isAwaitingCompactedSize).toBeUndefined();
  expect(toasts).toEqual(["Compact was skipped: made-up reason."]);
});

test("a compact the kit rejects fails with the error's text and no fall back to the command", async ($, on) => {
  const chat: FakeChat = {
    ...overspentChat(),
    isCompactMissing: true,
  };
  const toasts = recordToasts(on);
  const commands = recordCommands(on);

  fakeChat(on, chat);
  await startSession($);

  const band = await mountBand($, "terminal");

  await band.press(COMPACT_NOW);
  await band.unmount();

  expect(chat.kept.promptLog).toBeUndefined();
  expect(chat.kept.carriedDollars).toBeUndefined();
  expect(commands).toEqual([]);
  expect(toasts).toEqual(["Compact failed: no implementation for session.compact."]);
  expect(chat.kept.isCompacting?.value).toBe(false);
});

test("while the compact runs the band reads \"Compacting…\" with no button, and after it the flag is clear", async (
  $,
  on,
) => {
  const chat = waitingChat(on);

  fakeChat(on, chat);
  await startSession($);

  const band = await mountBand($, "terminal");
  const press = band.press(COMPACT_NOW);

  await chat.clock?.settle();

  const during = await mountBand($, "terminal");

  expect(chat.kept.isCompacting?.value).toBe(true);
  expect(await during.find({ type: "Text", text: COMPACTING_TEXT })).toBeDefined();
  expect(await during.find({ type: "Button", key: COMPACT_NOW_LABEL })).toBeUndefined();
  await during.unmount();
  await chat.clock?.advance(COMPACT_MS);
  await press;
  await band.unmount();

  expect(chat.kept.isCompacting?.value).toBe(false);
  expect(chat.kept.carriedDollars).toEqual({ value: 0, hasLasts: true });
});

test("a press while a turn runs fails with no engine call", async ($, on) => {
  const chat = overspentChat();
  const toasts = recordToasts(on);

  fakeChat(on, chat);
  await startSession($);
  await $.turn.start({ turnId: "running", text: "Rename the parser's entry point" });

  const band = await mountBand($, "terminal");

  await band.press(COMPACT_NOW);
  await band.unmount();

  expect(chat.compactInstructions).toBeUndefined();
  expect(toasts).toEqual(["Compact failed: Claude is still working."]);
});

test("a chat that starts while a compact was marked running clears the mark", async ($, on) => {
  const chat = overspentChat();

  chat.keptBefore.isCompacting = true;
  fakeChat(on, chat);
  await startSession($);

  const band = await mountBand($, "terminal");

  expect(chat.kept.isCompacting?.value).toBe(false);
  expect(await band.find({ type: "Text", text: COMPACTING_TEXT })).toBeUndefined();
  expect(await band.find({ type: "Button", key: COMPACT_NOW_LABEL })).toBeDefined();
  await band.unmount();
});
