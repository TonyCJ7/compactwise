import { expect, test } from "claude-code/testing";
import type { Engine } from "claude-code/testing";

import { DETAILS_LABEL, DETAILS_PANE_ID } from "../constants/view.constants";
import { mountBand } from "../utils/band.test.utils";
import { SUMMARY, fakeChat, sendPrompt } from "../utils/chat.test.utils";
import { mountDetails } from "../utils/details.test.utils";
import { toCompactedSizes, toPrompts } from "../utils/kept.utils";
import { expectDollars } from "../utils/money.test.utils";
import type { FakeChat } from "../types/chat.test.types";

const MODEL = "claude-fable-5-2";
const COMPACTED_SIZES = {
  contextTokens: 100000,
  writtenTokens: 75000,
};
const FIRST_REQUEST_DOLLARS = 0.005 + 1.2;
const KEPT_PROMPT = {
  text: "Carry on",
  requests: 1,
  dollars: 1.25,
};

const startSession = async ($: Engine): Promise<void> => {
  await $.session.start({ cwd: "/", surface: "terminal", isInteractive: true });
};

test("two prompts, a compaction and one more prompt keep one prompt and show the new size", async ($, on) => {
  const chat: FakeChat = {
    model: MODEL,
    tokens: 400000,
    keptBefore: {},
    kept: {},
  };

  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "one", "Rename the parser's entry point", 2);
  await sendPrompt($, "two", "Now update the README");
  await $.session.compact({ trigger: "manual", messages: SUMMARY });
  chat.tokens = COMPACTED_SIZES.contextTokens;
  chat.writtenTokens = COMPACTED_SIZES.writtenTokens;
  await sendPrompt($, "three", "Carry on");

  const band = await mountBand($, "terminal");

  expect(await band.find({ type: "Text", text: "100K of 1M · 10%" })).toBeDefined();
  expect(await band.find({ type: "Text", text: "$0.02/req" })).toBeDefined();
  await band.unmount();

  const prompts = toPrompts(chat.kept.promptLog?.value);

  expect(prompts.map((prompt) => prompt.text)).toEqual(["Carry on"]);
  expect(prompts[0]?.requests).toBe(1);
  expectDollars(prompts[0]?.dollars ?? Number.NaN, FIRST_REQUEST_DOLLARS);
  expect(toCompactedSizes(chat.kept.compactedSizes?.value)).toEqual(COMPACTED_SIZES);
});

test("a chat that restarts brings back its prompt list and its sizes, and counts on from them", async ($, on) => {
  const chat: FakeChat = {
    model: MODEL,
    tokens: 400000,
    keptBefore: {
      promptLog: [KEPT_PROMPT],
      compactedSizes: COMPACTED_SIZES,
    },
    kept: {},
  };

  fakeChat(on, chat);
  await startSession($);

  const band = await mountBand($, "terminal");

  expect(await band.find({ type: "Text", text: "28 requests left" })).toBeDefined();
  await band.unmount();
  await sendPrompt($, "four", "And the tests");

  expect(toPrompts(chat.kept.promptLog?.value).map((prompt) => prompt.text)).toEqual(["Carry on", "And the tests"]);
});

test("\"▸ Details\" opens the pane, which lists the finished prompts with their cost", async ($, on) => {
  const chat: FakeChat = {
    model: MODEL,
    tokens: 400000,
    keptBefore: {
      compactedSizes: COMPACTED_SIZES,
    },
    kept: {},
  };
  const opened: string[] = [];

  fakeChat(on, chat);
  on("ui.open", (_, e) => {
    opened.push(e.id);

    return { value: { isPlaced: true } };
  });
  await startSession($);
  await sendPrompt($, "one", "Rename the parser's entry point");

  const band = await mountBand($, "terminal");

  await band.press({ key: DETAILS_LABEL });
  await band.unmount();

  expect(opened).toEqual([DETAILS_PANE_ID]);

  const pane = await mountDetails($, "terminal");

  expect(await pane.find({ type: "Text", text: "Rename the parser's entry point" })).toBeDefined();
  expect(await pane.find({ type: "Text", text: "$0.08" })).toBeDefined();
  await pane.unmount();
});
