import { expect, test } from "claude-code/testing";
import type { Engine } from "claude-code/testing";
import type { RenderSurface } from "claude-code";

import { SETTINGS_KEY } from "../../../constants/store.constants";
import {
  DETAILS_ACTIONS,
  DETAILS_PANE_TITLE,
  NO_PROMPT_TEXT,
  TRACKING_LABEL_COLUMNS,
} from "../../../constants/view.constants";
import { fakeChat, recordToasts } from "../../../utils/chat.test.utils";
import { IDLE_SWITCH, modeTextsOf, mountDetails } from "../../../utils/details.test.utils";
import type { FakeChat } from "../../../types/chat.test.types";
import type { PromptRecord, Tracking } from "../../../types/state.types";

const SURFACES = ["terminal", "vscode"] as const;
const BUDGET_TEXT = "18 requests left · a compact costs $1.68 · carried so far $0.60";
const UNBROKEN_TEXT = "x".repeat(60);
const IDLE_OFF_TEXT = "[ ] Compact 2 minutes before the cache expires";
const IDLE_ON_TEXT = "[x] Compact 2 minutes before the cache expires";
const IDLE_ON = {
  mode: null,
  isIdleCompactOn: true,
};
const IDLE_OFF = {
  mode: null,
  isIdleCompactOn: false,
};
const NO_MODE_CHOSEN = ["( ) Off", "( ) Ask me each time", "( ) Compact automatically"];

const keptChat = (promptLog: PromptRecord[]): FakeChat => ({
  model: "claude-fable-5-2",
  tokens: 400000,
  keptBefore: {
    promptLog,
    compactedSizes: {
      contextTokens: 100000,
      writtenTokens: 75000,
    },
    carriedDollars: 0.6,
  },
  kept: {},
});

const startChat = async ($: Engine, surface: RenderSurface): Promise<void> => {
  await $.session.start({ cwd: "/", surface, isInteractive: true });
};

test("the pane shows the heading, the Budget row and a prompt with its cost on both surfaces", async ($, on) => {
  const prompts = [
    {
      text: "refactor the price table",
      requests: 14,
      dollars: 1.32,
      parts: null,
    },
    {
      text: "",
      requests: 6,
      dollars: 0.51,
      parts: null,
    },
  ];

  fakeChat(on, keptChat(prompts));

  for (const surface of SURFACES) {
    await startChat($, surface);

    const pane = await mountDetails($, surface);

    expect(await pane.find({ type: "Text", text: DETAILS_PANE_TITLE })).toBeDefined();
    expect(await pane.find({ type: "Text", text: /^fable-5-2$/ })).toBeDefined();
    expect(await pane.find({ type: "Text", text: /^Budget$/ })).toBeDefined();
    expect(await pane.find({ type: "Text", text: BUDGET_TEXT })).toBeDefined();
    expect(await pane.find({ type: "Text", text: "400K of 1M · 40%" })).toBeDefined();
    expect(await pane.find({ type: "Text", text: "refactor the price table" })).toBeDefined();
    expect(await pane.find({ type: "Text", text: /^\$1\.32$/ })).toBeDefined();
    expect((await pane.find({ type: "Text", text: NO_PROMPT_TEXT }))?.props.dimColor).toBe(true);
    await pane.unmount();
  }
});

test("the pane says so when no prompt has finished since the last compact", async ($, on) => {
  fakeChat(on, keptChat([]));
  await startChat($, "terminal");

  const pane = await mountDetails($, "terminal");

  expect(await pane.find({ type: "Text", text: "No prompt has finished since the last compact." })).toBeDefined();
  expect(await pane.find({ type: "Text", text: /^requests$/ })).toBeUndefined();
  await pane.unmount();
});

test("fifty prompts of 60 letters with no space are cut at the end, and the number columns keep their width", async (
  $,
  on,
) => {
  const prompts = Array.from({ length: 50 }, () => ({
    text: UNBROKEN_TEXT,
    requests: 9,
    dollars: 0.84,
    parts: null,
  }));

  fakeChat(on, keptChat(prompts));

  for (const surface of SURFACES) {
    await startChat($, surface);

    const pane = await mountDetails($, surface, { bodyColumns: 40 });
    const texts = await pane.findAll({ type: "Text", text: UNBROKEN_TEXT });
    const numberBoxes = (await pane.findAll({ type: "Box" })).filter((box) => box.props.justifyContent === "flex-end");

    expect(texts).toHaveLength(50);
    expect(texts.filter((text) => text.props.wrap !== "truncate-end")).toEqual([]);
    expect(numberBoxes).toHaveLength(3 * 50 + 2);
    expect(numberBoxes.filter((box) => typeof box.props.width !== "number")).toEqual([]);
    expect(numberBoxes.filter((box) => box.props.flexShrink !== 0)).toEqual([]);
    await pane.unmount();
  }
});

test("a press of the idle compact row saves the switch for all chats and checks the row", async ($, on) => {
  const chat = keptChat([]);

  fakeChat(on, chat);

  for (const surface of SURFACES) {
    await startChat($, surface);

    const pane = await mountDetails($, surface);

    expect(await pane.find({ type: "Text", text: /^Idle compact$/ })).toBeDefined();
    expect(await pane.find({ type: "Button", text: IDLE_OFF_TEXT })).toBeDefined();
    await pane.press(IDLE_SWITCH);
    await pane.unmount();

    const pressed = await mountDetails($, surface);

    expect(chat.store?.[SETTINGS_KEY]).toEqual(IDLE_ON);
    expect(chat.kept.settings?.value).toEqual(IDLE_ON);
    expect(await pressed.find({ type: "Button", text: IDLE_ON_TEXT })).toBeDefined();
    await pressed.press(IDLE_SWITCH);
    await pressed.unmount();

    const pressedTwice = await mountDetails($, surface);

    expect(chat.store?.[SETTINGS_KEY]).toEqual(IDLE_OFF);
    expect(await pressedTwice.find({ type: "Button", text: IDLE_OFF_TEXT })).toBeDefined();
    await pressedTwice.unmount();
  }
});

test("on the terminal the idle compact switch does not take the keyboard when the pane opens", async ($, on) => {
  fakeChat(on, keptChat([]));
  await startChat($, "terminal");

  const pane = await mountDetails($, "terminal");
  const idleSwitch = await pane.find({ type: "Button", key: DETAILS_ACTIONS.TOGGLE_IDLE });

  expect(idleSwitch?.props.label).toBe(IDLE_OFF_TEXT);
  expect(idleSwitch?.props).not.toHaveProperty("autoFocus");
  await pane.unmount();
});

test("a press whose store write is refused shows a toast and leaves the row unchecked", async ($, on) => {
  const chat = keptChat([]);
  const toasts = recordToasts(on);

  on("store.set", { key: SETTINGS_KEY }, () => ({ deny: "the store's lock is busy" }));
  fakeChat(on, chat);
  await startChat($, "terminal");

  const pane = await mountDetails($, "terminal");

  await pane.press(IDLE_SWITCH);
  await pane.unmount();

  const after = await mountDetails($, "terminal");

  expect(toasts).toEqual(["The setting could not be saved. Try again."]);
  expect(chat.kept.settings?.value).toEqual(IDLE_OFF);
  expect(await after.find({ type: "Button", text: IDLE_OFF_TEXT })).toBeDefined();
  await after.unmount();
});

for (const surface of SURFACES) {
  test(`on ${surface} the auto compact row has no choice marked until a press, which saves it for all chats`, async (
    $,
    on,
  ) => {
    const chat = keptChat([]);

    fakeChat(on, chat);
    await startChat($, surface);

    const pane = await mountDetails($, surface);

    expect(await pane.find({ type: "Text", text: /^Auto compact$/ })).toBeDefined();
    expect(await modeTextsOf(pane)).toEqual(NO_MODE_CHOSEN);
    await pane.press({ key: DETAILS_ACTIONS.MODE_ASK });
    await pane.unmount();

    const asked = await mountDetails($, surface);

    expect(chat.store?.[SETTINGS_KEY]).toEqual({
      mode: "ask",
      isIdleCompactOn: false,
    });
    expect(await modeTextsOf(asked)).toEqual(["( ) Off", "(•) Ask me each time", "( ) Compact automatically"]);
    await asked.press({ key: DETAILS_ACTIONS.MODE_OFF });
    await asked.unmount();

    const turnedOff = await mountDetails($, surface);

    expect(chat.store?.[SETTINGS_KEY]).toEqual({
      mode: "off",
      isIdleCompactOn: false,
    });
    expect(await modeTextsOf(turnedOff)).toEqual(["(•) Off", "( ) Ask me each time", "( ) Compact automatically"]);
    await turnedOff.press(IDLE_SWITCH);
    await turnedOff.unmount();

    const idleOn = await mountDetails($, surface);

    expect(chat.store?.[SETTINGS_KEY]).toEqual({
      mode: "off",
      isIdleCompactOn: true,
    });
    expect(await idleOn.find({ type: "Button", text: IDLE_ON_TEXT })).toBeDefined();
    await idleOn.press({ key: DETAILS_ACTIONS.MODE_AUTO });
    await idleOn.unmount();

    const auto = await mountDetails($, surface);

    expect(chat.store?.[SETTINGS_KEY]).toEqual({
      mode: "auto",
      isIdleCompactOn: true,
    });
    expect(await modeTextsOf(auto)).toEqual(["( ) Off", "( ) Ask me each time", "(•) Compact automatically"]);
    expect(await auto.find({ type: "Button", text: IDLE_ON_TEXT })).toBeDefined();
    await auto.unmount();
  });
}

test("the auto compact row comes before the idle compact row, and none of its buttons takes the keyboard", async (
  $,
  on,
) => {
  fakeChat(on, keptChat([]));
  await startChat($, "terminal");

  const pane = await mountDetails($, "terminal");
  const buttons = await pane.findAll({ type: "Button" });

  expect(buttons.map((button) => button.key)).toEqual([
    DETAILS_ACTIONS.MODE_OFF,
    DETAILS_ACTIONS.MODE_ASK,
    DETAILS_ACTIONS.MODE_AUTO,
    DETAILS_ACTIONS.TOGGLE_IDLE,
  ]);
  expect(buttons.filter((button) => Object.hasOwn(button.props, "autoFocus"))).toEqual([]);
  await pane.unmount();
});

const optionRowGapsOn = async ($: Engine, surface: RenderSurface): Promise<unknown[]> => {
  await startChat($, surface);

  const pane = await mountDetails($, surface);
  const boxes = await pane.findAll({ type: "Box" });

  await pane.unmount();

  return boxes
    .filter((box) => box.props.flexWrap === "wrap" && box.props.minWidth === 0)
    .map((box) => box.props.rowGap);
};

test("off the terminal the wrapped options of a setting row keep a small gap, and the terminal has none", async (
  $,
  on,
) => {
  fakeChat(on, keptChat([]));

  expect(await optionRowGapsOn($, "terminal")).toEqual([undefined, undefined]);
  // VS Code draws the step "xs" as no rows down, so the kit hands it on as 0.
  expect(await optionRowGapsOn($, "vscode")).toEqual([0, 0]);
  expect(await optionRowGapsOn($, "desktop")).toEqual(["xs", "xs"]);
});

const TRACKING: Tracking = {
  checks: [
    {
      waitMs: 1400,
      estimateWaitMs: 800,
      estimate: 5,
      actualRequests: 8,
    },
  ],
  checkCount: 12,
  checkDollars: 0.11,
  compactionCount: 2,
  compactionDollars: 1.68,
  avoidedDollars: 3.89,
  savingFromTokens: 100000,
  savingCacheExpiresAt: null,
};
const TRACKING_TEXTS = [
  "Saved by compacting",
  "$2.10 this chat · 2 compactions",
  "Checks",
  "12 · typical wait 1.4 s · $0.11",
  "estimate off by 3 requests on average",
];

const trackedChat = (tracking: unknown): FakeChat => {
  const chat = keptChat([]);

  chat.keptBefore.tracking = tracking;

  return chat;
};

test("the pane shows what compacting saved and what the checks cost, on both surfaces", async ($, on) => {
  fakeChat(on, trackedChat(TRACKING));

  for (const surface of SURFACES) {
    await startChat($, surface);

    const pane = await mountDetails($, surface, { bodyColumns: 40 });
    const savedLabel = await pane.find({ type: "Text", text: "Saved by compacting" });
    const boxes = await pane.findAll({ type: "Box" });
    const labelBoxes = boxes.filter((box) => box.props.width === TRACKING_LABEL_COLUMNS);

    for (const text of TRACKING_TEXTS) {
      expect(await pane.find({ type: "Text", text })).toBeDefined();
    }

    expect(savedLabel?.props.dimColor).toBe(true);
    expect(labelBoxes).toHaveLength(3);
    expect(labelBoxes.filter((box) => box.props.flexShrink !== 0)).toEqual([]);
    await pane.unmount();
  }
});

test("the pane shows no tracking line for a chat with nothing tracked", async ($, on) => {
  fakeChat(on, keptChat([]));
  await startChat($, "terminal");

  const pane = await mountDetails($, "terminal");

  expect(await pane.find({ type: "Text", text: "Saved by compacting" })).toBeUndefined();
  expect(await pane.find({ type: "Text", text: "Checks" })).toBeUndefined();
  await pane.unmount();
});

test("the pane shows no tracking line for a kept tracking of a wrong shape", async ($, on) => {
  fakeChat(on, trackedChat({
    ...TRACKING,
    checkDollars: "0.11",
  }));
  await startChat($, "terminal");

  const pane = await mountDetails($, "terminal");

  expect(await pane.find({ type: "Text", text: "Saved by compacting" })).toBeUndefined();
  expect(await pane.find({ type: "Text", text: "Checks" })).toBeUndefined();
  await pane.unmount();
});
