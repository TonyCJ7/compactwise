import { expect, test } from "claude-code/testing";
import type { Engine } from "claude-code/testing";

import { SETTINGS_KEY } from "../../constants/store.constants";
import { DETAILS_ACTIONS, DETAILS_LABEL } from "../../constants/view.constants";
import type { FakeChat } from "../../types/chat.test.types";
import type { UnknownRecord } from "../../types/common.types";
import { mountBand } from "../band.test.utils";
import { fakeChat, recordToasts, sendPrompt } from "../chat.test.utils";
import { IDLE_SWITCH, modeTextsOf, mountDetails } from "../details.test.utils";

const NOTICE_START = /^When your budget for this chat is used up/;
const NOT_SAVED_TEXT = "The setting could not be saved. Try again.";
const READ_REFUSED = { deny: "the store's lock is busy" };
const AUTO_WITH_IDLE_ON = {
  mode: "auto",
  isIdleCompactOn: true,
};

const chatOf = (keptBefore: UnknownRecord = {}): FakeChat => ({
  model: "claude-fable-5-2",
  tokens: 400000,
  keptBefore,
  kept: {},
});

const startChat = async ($: Engine): Promise<void> => {
  await $.session.start({ cwd: "/", surface: "terminal", isInteractive: true });
};

const pressInPane = async ($: Engine, key: string): Promise<void> => {
  const pane = await mountDetails($, "terminal");

  await pane.press({ key });
  await pane.unmount();
};

const modeTextsInPane = async ($: Engine): Promise<string[]> => {
  const pane = await mountDetails($, "terminal");
  const texts = await modeTextsOf(pane);

  await pane.unmount();

  return texts;
};

const idleTextInPane = async ($: Engine): Promise<string> => {
  const pane = await mountDetails($, "terminal");
  const idleSwitch = await pane.find({ type: "Button", ...IDLE_SWITCH });

  await pane.unmount();

  return idleSwitch?.text ?? "";
};

test("a mode pressed here keeps the idle switch another chat turned on after this pane opened", async ($, on) => {
  const chat = chatOf();
  let stored: unknown = {
    mode: null,
    isIdleCompactOn: false,
  };

  on("store.get", { key: SETTINGS_KEY }, () => ({ value: stored }));
  fakeChat(on, chat);
  await startChat($);

  const pane = await mountDetails($, "terminal");

  stored = { isIdleCompactOn: true };
  await pane.press({ key: DETAILS_ACTIONS.MODE_AUTO });
  await pane.unmount();

  expect(chat.store?.[SETTINGS_KEY]).toEqual({
    mode: "auto",
    isIdleCompactOn: true,
  });
  expect(chat.kept.settings?.value).toEqual({
    mode: "auto",
    isIdleCompactOn: true,
  });
});

test("the idle switch pressed here keeps the mode another chat chose after this pane opened", async ($, on) => {
  const chat = chatOf();
  let stored: unknown = {
    mode: null,
    isIdleCompactOn: false,
  };

  on("store.get", { key: SETTINGS_KEY }, () => ({ value: stored }));
  fakeChat(on, chat);
  await startChat($);

  const pane = await mountDetails($, "terminal");

  stored = {
    mode: "ask",
    isIdleCompactOn: false,
  };
  await pane.press(IDLE_SWITCH);
  await pane.unmount();

  expect(chat.store?.[SETTINGS_KEY]).toEqual({
    mode: "ask",
    isIdleCompactOn: true,
  });
});

test("a press whose store read is refused shows the toast, writes nothing and leaves the row", async ($, on) => {
  const chat = chatOf();
  const toasts = recordToasts(on);
  let isReadable = true;

  on("store.get", { key: SETTINGS_KEY }, (_, e, next) => {
    return isReadable
      ? next(e)
      : { deny: "the store's lock is busy" };
  });
  fakeChat(on, chat);
  await startChat($);
  isReadable = false;
  await pressInPane($, DETAILS_ACTIONS.MODE_ASK);
  await pressInPane($, DETAILS_ACTIONS.TOGGLE_IDLE);

  expect(toasts).toEqual([NOT_SAVED_TEXT, NOT_SAVED_TEXT]);
  expect(chat.store?.[SETTINGS_KEY]).toBeUndefined();
  expect(await modeTextsInPane($)).toEqual(["( ) Off", "( ) Ask me each time", "( ) Compact automatically"]);
  expect(chat.kept.settings?.value).toEqual({
    mode: null,
    isIdleCompactOn: false,
  });
});

test("a mode press whose store write is refused shows the toast and leaves the row and the question", async (
  $,
  on,
) => {
  const chat = chatOf({ isQuestionShown: true });
  const toasts = recordToasts(on);

  on("store.set", { key: SETTINGS_KEY }, () => ({ deny: "the store's lock is busy" }));
  fakeChat(on, chat);
  await startChat($);

  const band = await mountBand($, "terminal");

  await band.press({ key: "Off" });
  await band.unmount();

  const after = await mountBand($, "terminal");

  expect(toasts).toEqual([NOT_SAVED_TEXT]);
  expect(chat.kept.isQuestionShown).toBeUndefined();
  expect(await after.find({ type: "Text", text: NOTICE_START })).toBeDefined();
  expect(await modeTextsInPane($)).toEqual(["( ) Off", "( ) Ask me each time", "( ) Compact automatically"]);
  await after.unmount();
});

test("the idle switch pressed while the question is open leaves the question open", async ($, on) => {
  const chat = chatOf({ isQuestionShown: true });

  fakeChat(on, chat);
  await startChat($);
  await pressInPane($, DETAILS_ACTIONS.TOGGLE_IDLE);

  const band = await mountBand($, "terminal");

  expect(chat.store?.[SETTINGS_KEY]).toEqual({
    mode: null,
    isIdleCompactOn: true,
  });
  expect(await band.find({ type: "Text", text: NOTICE_START })).toBeDefined();
  await band.unmount();
});

test("a mode chosen in the pane while the question is open closes the question", async ($, on) => {
  const chat = chatOf({ isQuestionShown: true });

  fakeChat(on, chat);
  await startChat($);
  await pressInPane($, DETAILS_ACTIONS.MODE_AUTO);

  const band = await mountBand($, "terminal");

  expect(chat.kept.isQuestionShown).toEqual({ value: false, hasLasts: false });
  expect(await band.find({ type: "Text", text: NOTICE_START })).toBeUndefined();
  await band.unmount();
});

test("a store read refused when a prompt finishes keeps the settings this chat read last", async ($, on) => {
  let isReadable = true;

  on("store.get", { key: SETTINGS_KEY }, () => {
    return isReadable
      ? { value: AUTO_WITH_IDLE_ON }
      : READ_REFUSED;
  });
  fakeChat(on, chatOf());
  await startChat($);
  isReadable = false;
  await sendPrompt($, "one");

  expect(await modeTextsInPane($)).toEqual(["( ) Off", "( ) Ask me each time", "(•) Compact automatically"]);
  expect(await idleTextInPane($)).toBe("[x] Compact 2 minutes before the cache expires");
});

test("a store read refused when \"▸ Details\" is pressed keeps the settings this chat read last", async ($, on) => {
  let isReadable = true;

  on("store.get", { key: SETTINGS_KEY }, () => {
    return isReadable
      ? { value: AUTO_WITH_IDLE_ON }
      : READ_REFUSED;
  });
  on("ui.open", () => ({ value: { isPlaced: true } }));
  fakeChat(on, chatOf());
  await startChat($);
  isReadable = false;

  const band = await mountBand($, "terminal");

  await band.press({ key: DETAILS_LABEL });
  await band.unmount();

  expect(await modeTextsInPane($)).toEqual(["( ) Off", "( ) Ask me each time", "(•) Compact automatically"]);
  expect(await idleTextInPane($)).toBe("[x] Compact 2 minutes before the cache expires");
});

test("after a refused store read, the next read that works shows what another chat changed", async ($, on) => {
  let isReadable = true;
  let stored: unknown = AUTO_WITH_IDLE_ON;

  on("store.get", { key: SETTINGS_KEY }, () => {
    return isReadable
      ? { value: stored }
      : READ_REFUSED;
  });
  fakeChat(on, chatOf());
  await startChat($);
  isReadable = false;
  stored = {
    mode: "ask",
    isIdleCompactOn: false,
  };
  await sendPrompt($, "one");

  expect(await modeTextsInPane($)).toEqual(["( ) Off", "( ) Ask me each time", "(•) Compact automatically"]);

  isReadable = true;
  await sendPrompt($, "two");

  expect(await modeTextsInPane($)).toEqual(["( ) Off", "(•) Ask me each time", "( ) Compact automatically"]);
  expect(await idleTextInPane($)).toBe("[ ] Compact 2 minutes before the cache expires");
});
