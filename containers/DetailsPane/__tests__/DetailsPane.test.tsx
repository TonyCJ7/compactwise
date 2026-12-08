import { expect, test } from "claude-code/testing";
import type { Engine, FoundElement } from "claude-code/testing";
import type { RenderSurface } from "claude-code";

import { MINUTE_MS } from "../../../constants/cache.constants";
import { CHART_HEADING, CHART_LEGEND_MARK } from "../../../constants/chart.constants";
import { COMPACT_INSTRUCTIONS, COMPACT_KINDS } from "../../../constants/compact.constants";
import { LOGO_MARK_ALT, PANE_MARK_PX, TERMINAL_MARK } from "../../../constants/logo.constants";
import { CACHE_LIFETIMES } from "../../../constants/price.constants";
import { SETTINGS_KEY } from "../../../constants/store.constants";
import {
  ACCENT_COLOR,
  CARD_BASE_COLUMNS,
  CARD_PADDING_ROWS,
  COMPACTING_TEXT,
  DETAILS_ACTIONS,
  LEVEL_COLORS,
  LEVEL_DOT,
  MODE_SETTING_LABEL,
  NO_PROMPT_TEXT,
  NOT_CHOSEN_OPTION,
  PROMPTS_HEADING,
  QUIET_COLOR,
  ROW_GAP,
  SECTION_GAP,
  TIGHT_ROW_GAP,
  TRACKING_LABEL_COLUMNS,
} from "../../../constants/view.constants";
import { costChartLines, readCostChart } from "../../../utils/chart.utils";
import { SAMPLE_PROMPTS, SAMPLE_RECT } from "../../../utils/chart.test.utils";
import { FAKE_SESSION, fakeChat, recordToasts } from "../../../utils/chat.test.utils";
import { IDLE_SWITCH, modeTextsOf, mountDetails } from "../../../utils/details.test.utils";
import type { FakeChat } from "../../../types/chat.test.types";
import type { MountedDetails } from "../../../types/details.test.types";
import type { PromptRecord, Tracking } from "../../../types/state.types";

const SURFACES = ["terminal", "vscode"] as const;
const BUDGET_DETAIL = "at 400K, less as the chat grows · a compact costs $1.68 · carried so far $0.60";
const BUDGET_TEXT = `next prompt budget ~18 requests · compact if more · ${BUDGET_DETAIL}`;
const UNBROKEN_TEXT = "x".repeat(60);
const IDLE_OFF_TEXT = "[ ] Compact 2 minutes before the cache expires";
const IDLE_ON_TEXT = "[x] Compact 2 minutes before the cache expires";
const IDLE_TEXT = "Compact 2 minutes before the cache expires";
const CHECKBOX_ON_ALT = "Idle compact is on";
const CHECKBOX_OFF_ALT = "Idle compact is off";
const CHECKBOX_ALT_TEXTS = [CHECKBOX_ON_ALT, CHECKBOX_OFF_ALT];
const CHECKBOX_SIZE_PX = 16;
const IDLE_ON = {
  mode: null,
  isIdleCompactOn: true,
};
const IDLE_OFF = {
  mode: null,
  isIdleCompactOn: false,
};
const NO_MODE_CHOSEN = ["Off", "Ask me each time", "Compact automatically"];
const SAMPLE_ALT = "Cost per prompt since the last compact, $4.42 in all. The highest is prompt 5 at $1.32. "
  + "cache read 65%, cache write 14%, output 19%, new input 2%.";
const MODE_OPTIONS = [
  {
    value: DETAILS_ACTIONS.MODE_OFF,
    label: "Off",
  },
  {
    value: DETAILS_ACTIONS.MODE_ASK,
    label: "Ask me each time",
  },
  {
    value: DETAILS_ACTIONS.MODE_AUTO,
    label: "Compact automatically",
  },
];
const LEGEND_LABELS = ["cache read", "cache write", "output", "new input"];
const OVERSPENT_CARRIED_DOLLARS = 2.52;
const BUDGET_TEXTS = /next prompt budget|next prompt:|overspent|for your next prompt/;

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

const headingOrderOf = async (pane: MountedDetails): Promise<string[]> => {
  const texts = await pane.findAll({ type: "Text" });

  return texts.map((text) => text.text).filter((text) => text === CHART_HEADING || text === PROMPTS_HEADING);
};

const sampleChat = (): FakeChat => ({
  ...keptChat(SAMPLE_PROMPTS),
  promptCache: {
    isWarm: true,
    expiresAt: FAKE_SESSION.now + 42 * MINUTE_MS,
    ttl: CACHE_LIFETIMES.ONE_HOUR,
  },
});

const overspentChat = (): FakeChat => {
  const chat = keptChat(SAMPLE_PROMPTS);

  chat.keptBefore.carriedDollars = OVERSPENT_CARRIED_DOLLARS;

  return chat;
};

const isCard = (child: unknown): boolean => {
  if (typeof child !== "object" || child === null || !("props" in child)) {
    return false;
  }

  const { props } = child;

  if (typeof props !== "object" || props === null || !("width" in props) || !("borderStyle" in props)) {
    return false;
  }

  return props.width === CARD_BASE_COLUMNS && props.borderStyle === "round";
};

const checkboxAltsOf = async (pane: MountedDetails): Promise<unknown[]> => {
  const images = await pane.findAll({ type: "Svg" });

  return images.map((image) => image.props.alt).filter((alt) => CHECKBOX_ALT_TEXTS.includes(String(alt)));
};

const chartImagesOf = async (pane: MountedDetails): Promise<unknown[]> => {
  const images = await pane.findAll({ type: "Svg" });

  return images.filter((image) => String(image.props.alt).startsWith(CHART_HEADING)).map((image) => image.props);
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

    expect(await pane.find({ type: "Text", text: /^Compact$/ })).toBeDefined();
    expect(await pane.find({ type: "Text", text: /^wise$/ })).toBeDefined();
    expect(await pane.find({ type: "Text", text: /^fable-5-2$/ })).toBeDefined();
    expect(await pane.find({ type: "Text", text: /^Budget$/ })).toBeDefined();
    expect(await pane.find({ type: "Text", text: "refactor the price table" })).toBeDefined();
    expect(await pane.find({ type: "Text", text: /^\$1\.32$/ })).toBeDefined();

    if (surface === "terminal") {
      expect(await pane.find({ type: "Text", text: BUDGET_TEXT })).toBeDefined();
      expect(await pane.find({ type: "Text", text: "400K of 1M · 40%" })).toBeDefined();
      expect((await pane.find({ type: "Text", text: NO_PROMPT_TEXT }))?.props.dimColor).toBe(true);
    } else {
      expect(await pane.find({ type: "Text", text: /^requests for your next prompt · compact if more$/ }))
        .toBeDefined();
      expect(await pane.find({ type: "Text", text: BUDGET_DETAIL })).toBeDefined();
      expect(await pane.find({ type: "Text", text: /^400K of 1M$/ })).toBeDefined();
      expect((await pane.find({ type: "Text", text: NO_PROMPT_TEXT }))?.props.color).toBe(QUIET_COLOR);
    }

    await pane.unmount();
  }
});

test("on an expired cache the pane draws no Budget card or row, on both surfaces", async ($, on) => {
  fakeChat(on, {
    ...keptChat(SAMPLE_PROMPTS),
    promptCache: {
      isWarm: false,
      expiresAt: FAKE_SESSION.now,
      ttl: CACHE_LIFETIMES.ONE_HOUR,
    },
  });

  for (const surface of SURFACES) {
    await startChat($, surface);

    const pane = await mountDetails($, surface);

    expect(await pane.find({ type: "Text", text: /^Cache$/ })).toBeDefined();
    expect(await pane.find({ type: "Text", text: /^Budget$/ })).toBeUndefined();
    expect(await pane.find({ type: "Text", text: BUDGET_TEXTS })).toBeUndefined();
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
    expect(await headingOrderOf(pane)).toEqual([CHART_HEADING, PROMPTS_HEADING]);
    await pane.unmount();
  }
});

test("a press of the idle compact row saves the switch for all chats and checks the row", async ($, on) => {
  const chat = keptChat([]);

  fakeChat(on, chat);

  for (const surface of SURFACES) {
    const offText = surface === "terminal"
      ? IDLE_OFF_TEXT
      : IDLE_TEXT;
    const onText = surface === "terminal"
      ? IDLE_ON_TEXT
      : IDLE_TEXT;

    await startChat($, surface);

    const pane = await mountDetails($, surface);

    expect(await pane.find({ type: "Text", text: /^Idle compact$/ })).toBeDefined();
    expect((await pane.find({ type: "Button", key: DETAILS_ACTIONS.TOGGLE_IDLE }))?.text).toBe(offText);
    await pane.press(IDLE_SWITCH);
    await pane.unmount();

    const pressed = await mountDetails($, surface);

    expect(chat.store?.[SETTINGS_KEY]).toEqual(IDLE_ON);
    expect(chat.kept.settings?.value).toEqual(IDLE_ON);
    expect((await pressed.find({ type: "Button", key: DETAILS_ACTIONS.TOGGLE_IDLE }))?.text).toBe(onText);
    await pressed.press(IDLE_SWITCH);
    await pressed.unmount();

    const pressedTwice = await mountDetails($, surface);

    expect(chat.store?.[SETTINGS_KEY]).toEqual(IDLE_OFF);
    expect((await pressedTwice.find({ type: "Button", key: DETAILS_ACTIONS.TOGGLE_IDLE }))?.text).toBe(offText);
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

test("in the editor the idle compact row draws a checkbox beside its button", async ($, on) => {
  fakeChat(on, keptChat([]));
  await startChat($, "terminal");

  const terminal = await mountDetails($, "terminal");
  const terminalSwitch = await terminal.find({ type: "Button", key: DETAILS_ACTIONS.TOGGLE_IDLE });

  expect(await checkboxAltsOf(terminal)).toEqual([]);
  expect(terminalSwitch?.text.startsWith("[ ]")).toBe(true);
  await terminal.unmount();
  await startChat($, "vscode");

  const pane = await mountDetails($, "vscode");
  const checkbox = (await pane.findAll({ type: "Svg" })).find((image) => image.props.alt === CHECKBOX_OFF_ALT);

  expect(await checkboxAltsOf(pane)).toEqual([CHECKBOX_OFF_ALT]);
  expect(checkbox?.props).toMatchObject({
    width: CHECKBOX_SIZE_PX,
    height: CHECKBOX_SIZE_PX,
  });
  expect((await pane.find({ type: "Button", key: DETAILS_ACTIONS.TOGGLE_IDLE }))?.text).toBe(IDLE_TEXT);
  expect(await boxesHolding(pane, IDLE_TEXT)).toHaveLength(2);
  await pane.press(IDLE_SWITCH);
  await pane.unmount();

  const pressed = await mountDetails($, "vscode");

  expect(await checkboxAltsOf(pressed)).toEqual([CHECKBOX_ON_ALT]);
  expect((await pressed.find({ type: "Button", key: DETAILS_ACTIONS.TOGGLE_IDLE }))?.text).toBe(IDLE_TEXT);
  await pressed.unmount();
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
  expect((await after.find({ type: "Button", key: DETAILS_ACTIONS.TOGGLE_IDLE }))?.text).toBe(IDLE_OFF_TEXT);
  await after.unmount();
});

test("on the terminal the auto compact row has no choice marked until a press, which saves it for all chats", async (
  $,
  on,
) => {
  const chat = keptChat([]);

  fakeChat(on, chat);
  await startChat($, "terminal");

  const pane = await mountDetails($, "terminal");

  expect(await pane.find({ type: "Text", text: /^Auto compact$/ })).toBeDefined();
  expect(await modeTextsOf(pane)).toEqual(NO_MODE_CHOSEN);
  await pane.press({ key: DETAILS_ACTIONS.MODE_ASK });
  await pane.unmount();

  const asked = await mountDetails($, "terminal");

  expect(chat.store?.[SETTINGS_KEY]).toEqual({
    mode: "ask",
    isIdleCompactOn: false,
  });
  expect(await modeTextsOf(asked)).toEqual(["Off", "Ask me each time (2)", "Compact automatically"]);
  await asked.press({ key: DETAILS_ACTIONS.MODE_OFF });
  await asked.unmount();

  const turnedOff = await mountDetails($, "terminal");

  expect(chat.store?.[SETTINGS_KEY]).toEqual({
    mode: "off",
    isIdleCompactOn: false,
  });
  expect(await modeTextsOf(turnedOff)).toEqual(["Off (1)", "Ask me each time", "Compact automatically"]);
  await turnedOff.press(IDLE_SWITCH);
  await turnedOff.unmount();

  const idleOn = await mountDetails($, "terminal");

  expect(chat.store?.[SETTINGS_KEY]).toEqual({
    mode: "off",
    isIdleCompactOn: true,
  });
  expect((await idleOn.find({ type: "Button", key: DETAILS_ACTIONS.TOGGLE_IDLE }))?.text).toBe(IDLE_ON_TEXT);
  await idleOn.press({ key: DETAILS_ACTIONS.MODE_AUTO });
  await idleOn.unmount();

  const auto = await mountDetails($, "terminal");

  expect(chat.store?.[SETTINGS_KEY]).toEqual({
    mode: "auto",
    isIdleCompactOn: true,
  });
  expect(await modeTextsOf(auto)).toEqual(["Off", "Ask me each time", "Compact automatically (3)"]);
  expect((await auto.find({ type: "Button", key: DETAILS_ACTIONS.TOGGLE_IDLE }))?.text).toBe(IDLE_ON_TEXT);
  await auto.unmount();
});

test("on vscode the auto compact row is a dropdown with no choice until a pick, which saves it for all chats", async (
  $,
  on,
) => {
  const chat = keptChat([]);

  fakeChat(on, chat);
  await startChat($, "vscode");

  const pane = await mountDetails($, "vscode");
  const dropdown = await pane.find({ type: "Select", key: MODE_SETTING_LABEL });

  expect(await pane.find({ type: "Text", text: /^Auto compact$/ })).toBeDefined();
  expect(await modeTextsOf(pane)).toEqual(["", "", ""]);
  expect(dropdown?.props.options).toEqual([NOT_CHOSEN_OPTION, ...MODE_OPTIONS]);
  expect(dropdown?.props.value).toBe(NOT_CHOSEN_OPTION.value);
  await pane.select({ key: MODE_SETTING_LABEL, value: NOT_CHOSEN_OPTION.value });

  expect(chat.store?.[SETTINGS_KEY]).toBeUndefined();
  await pane.select({ key: MODE_SETTING_LABEL, value: DETAILS_ACTIONS.MODE_ASK });
  await pane.unmount();

  const asked = await mountDetails($, "vscode");
  const askedDropdown = await asked.find({ type: "Select", key: MODE_SETTING_LABEL });

  expect(chat.store?.[SETTINGS_KEY]).toEqual({
    mode: "ask",
    isIdleCompactOn: false,
  });
  expect(askedDropdown?.props.options).toEqual(MODE_OPTIONS);
  expect(askedDropdown?.props.value).toBe(DETAILS_ACTIONS.MODE_ASK);
  await asked.select({ key: MODE_SETTING_LABEL, value: DETAILS_ACTIONS.MODE_AUTO });
  await asked.press(IDLE_SWITCH);
  await asked.unmount();

  const auto = await mountDetails($, "vscode");

  expect(chat.store?.[SETTINGS_KEY]).toEqual({
    mode: "auto",
    isIdleCompactOn: true,
  });
  expect((await auto.find({ type: "Select", key: MODE_SETTING_LABEL }))?.props.value).toBe(DETAILS_ACTIONS.MODE_AUTO);
  expect((await auto.find({ type: "Button", key: DETAILS_ACTIONS.TOGGLE_IDLE }))?.text).toBe(IDLE_TEXT);
  await auto.unmount();
});

test("the auto compact row comes before the idle compact row, and none of its buttons takes the keyboard", async (
  $,
  on,
) => {
  fakeChat(on, keptChat([]));
  await startChat($, "terminal");

  const pane = await mountDetails($, "terminal");
  const buttons = await pane.findAll({ type: "Button" });

  expect(buttons.map((button) => button.key)).toEqual([
    DETAILS_ACTIONS.COMPACT_NOW,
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
  expect(await optionRowGapsOn($, "vscode")).toEqual([ROW_GAP, ROW_GAP]);
  expect(await optionRowGapsOn($, "desktop")).toEqual([ROW_GAP, ROW_GAP]);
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

    expect(savedLabel?.props).toMatchObject(surface === "terminal"
      ? { dimColor: true }
      : { color: QUIET_COLOR });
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

test("on vscode the pane draws the header, the four cards, the compact button, the graph and the dropdown", async (
  $,
  on,
) => {
  const chat = sampleChat();
  const toasts = recordToasts(on);

  fakeChat(on, chat);
  await startChat($, "vscode");

  const pane = await mountDetails($, "vscode");
  const images = await pane.findAll({ type: "Svg" });
  const logo = images.find((image) => image.props.alt === LOGO_MARK_ALT);
  const cards = (await pane.findAll({ type: "Box" })).filter((box) => box.props.borderStyle === "round");
  const compact = await pane.find({ type: "Button", key: DETAILS_ACTIONS.COMPACT_NOW });
  const dropdown = await pane.find({ type: "Select", key: MODE_SETTING_LABEL });

  expect(await chartImagesOf(pane)).toHaveLength(1);
  expect((await chartImagesOf(pane))[0]).toMatchObject({ alt: SAMPLE_ALT });
  expect(String(images.find((image) => image.props.alt === SAMPLE_ALT)?.props.source)).toContain(SAMPLE_RECT);
  expect(images.find((image) => image.props.alt === SAMPLE_ALT)?.props.width).toBeUndefined();
  expect(logo?.props).toMatchObject({ width: PANE_MARK_PX, height: PANE_MARK_PX });
  expect((await pane.find({ type: "Text", text: /^Compact$/ }))?.props.weight).toBe("bold");
  expect((await pane.find({ type: "Text", text: /^wise$/ }))?.props).toMatchObject({
    weight: "bold",
    color: ACCENT_COLOR,
  });
  expect(cards).toHaveLength(5);

  const texts = (await pane.findAll({ type: "Text" })).map((text) => text.text);

  const cardTexts = [
    "● warm",
    "40%",
    "400K of 1M",
    "$0.08",
    "per request",
    "● ~18",
    "requests for your next prompt · compact if more",
  ];

  for (const text of cardTexts) {
    expect(texts).toContain(text);
  }

  expect(await pane.find({ type: "Text", text: /^expires in 42 min · rebuild if cold \$\d+\.\d\d$/ })).toBeDefined();
  expect(await pane.find({ type: "Text", text: BUDGET_DETAIL })).toBeDefined();
  expect(compact?.props.label).toBe("Compact now");
  expect(compact?.props).not.toHaveProperty("dimColor");
  expect(dropdown?.props.options).toEqual([NOT_CHOSEN_OPTION, ...MODE_OPTIONS]);
  await pane.press({ key: DETAILS_ACTIONS.COMPACT_NOW });

  expect(chat.compactInstructions).toEqual([COMPACT_INSTRUCTIONS[COMPACT_KINDS.NOW]]);
  expect(toasts).toEqual([]);
  await pane.unmount();
});

test("on the terminal the pane draws the graph in block rows, the legend and a key on every setting only", async (
  $,
  on,
) => {
  fakeChat(on, sampleChat());
  await startChat($, "terminal");

  const pane = await mountDetails($, "terminal");
  const texts = (await pane.findAll({ type: "Text" })).map((text) => text.text);
  const buttons = await pane.findAll({ type: "Button" });
  const chartTexts = (await pane.findAll({ type: "Text" }))
    .map((text) => [text.text, text.props.color ?? null])
    .slice(texts.indexOf(CHART_HEADING) + 2, texts.indexOf(CHART_LEGEND_MARK));
  const sampleChart = readCostChart(SAMPLE_PROMPTS);
  const sampleLines = (sampleChart === null ? [] : costChartLines(sampleChart)).flatMap((line) => [
    [line.tick, null],
    ...line.cells.map((cell) => [cell.text, cell.color]),
  ]);

  expect(await pane.findAll({ type: "Svg" })).toEqual([]);
  expect((await pane.find({ type: "Text", text: TERMINAL_MARK }))?.props.color).toBe(ACCENT_COLOR);
  expect(texts.filter((text) => text === "$1.50" || text === "$0.75")).toEqual(["$1.50", "$0.75"]);
  expect(chartTexts).toHaveLength(7 * (1 + SAMPLE_PROMPTS.length));
  expect(chartTexts).toEqual(sampleLines);

  for (const label of LEGEND_LABELS) {
    expect(texts).toContain(label);
  }

  expect(buttons.map((button) => button.props.hotkey)).toEqual([undefined, "1", "2", "3", "i"]);
  expect((await pane.find({ type: "Button", key: DETAILS_ACTIONS.COMPACT_NOW }))?.text).toBe("Compact now");
  expect(await pane.find({ type: "Text", text: BUDGET_TEXT })).toBeDefined();
  expect(await pane.find({ type: "Text", text: "400K of 1M · 40%" })).toBeDefined();
  await pane.unmount();
});

test("a main compact button has no key, is the primary one on the terminal and the filled one on vscode", async (
  $,
  on,
) => {
  fakeChat(on, overspentChat());

  for (const surface of SURFACES) {
    await startChat($, surface);

    const pane = await mountDetails($, surface);
    const compact = await pane.find({ type: "Button", key: DETAILS_ACTIONS.COMPACT_NOW });

    expect(compact?.props.label).toBe("Compact now");
    expect(compact?.props.hotkey).toBeUndefined();

    if (surface === "terminal") {
      expect(compact?.props.variant).toBe("primary");
    } else {
      expect(compact?.props.dimColor).toBeUndefined();
    }

    await pane.unmount();
  }
});

test("no graph with no prompt, and none for a model with no price", async ($, on) => {
  fakeChat(on, keptChat([]));

  for (const surface of SURFACES) {
    await startChat($, surface);

    const pane = await mountDetails($, surface);

    expect(await pane.find({ type: "Text", text: CHART_HEADING })).toBeUndefined();
    expect(await chartImagesOf(pane)).toEqual([]);
    await pane.unmount();
  }
});

test("a model with no price draws no Now card and no graph", async ($, on) => {
  const unpriced = SAMPLE_PROMPTS.map((prompt) => ({
    ...prompt,
    dollars: 0,
    parts: null,
  }));

  fakeChat(on, {
    ...keptChat(unpriced),
    model: "made-up-model",
  });

  for (const surface of SURFACES) {
    await startChat($, surface);

    const pane = await mountDetails($, surface);

    expect(await pane.find({ type: "Text", text: CHART_HEADING })).toBeUndefined();
    expect(await pane.find({ type: "Text", text: /^Now$/ })).toBeUndefined();
    expect(await chartImagesOf(pane)).toEqual([]);
    await pane.unmount();
  }
});

test("no compact button while a turn runs, and the Budget card reads \"Compacting…\" while a compact runs", async (
  $,
  on,
) => {
  const chat = sampleChat();

  fakeChat(on, chat);
  await startChat($, "vscode");
  await $.turn.start({ turnId: "running", text: "Rename the parser's entry point" });

  const turning = await mountDetails($, "vscode");

  expect(await turning.find({ type: "Button", key: DETAILS_ACTIONS.COMPACT_NOW })).toBeUndefined();
  await turning.unmount();
  await $.turn.complete({ turnId: "running", answer: "", durationMs: 1, isAborted: false, reason: "answer" });

  const ready = await mountDetails($, "vscode");

  expect(await ready.find({ type: "Button", key: DETAILS_ACTIONS.COMPACT_NOW })).toBeDefined();
  await ready.unmount();
  chat.keptBefore.isCompacting = true;

  const compacting = await mountDetails($, "vscode");

  expect(await compacting.find({ type: "Text", text: COMPACTING_TEXT })).toBeDefined();
  expect(await compacting.find({ type: "Button", key: DETAILS_ACTIONS.COMPACT_NOW })).toBeUndefined();
  await compacting.unmount();
});

test("on vscode no text is dim, second-rank texts are inactive, and only the dots carry a level colour", async (
  $,
  on,
) => {
  const levelColors: unknown[] = Object.values(LEVEL_COLORS);

  fakeChat(on, sampleChat());
  await startChat($, "vscode");

  const pane = await mountDetails($, "vscode");
  const texts = await pane.findAll({ type: "Text" });
  const coloured = texts.filter((text) => levelColors.includes(text.props.color));

  expect(texts.filter((text) => Object.hasOwn(text.props, "dimColor"))).toEqual([]);
  expect((await pane.find({ type: "Text", text: /^requests$/ }))?.props.color).toBe(QUIET_COLOR);
  expect((await pane.find({ type: "Text", text: /^Cache$/ }))?.props.color).toBe(QUIET_COLOR);
  expect(coloured.length).toBeGreaterThan(0);
  expect(coloured.filter((text) => text.text.trim() !== LEVEL_DOT)).toEqual([]);
  await pane.unmount();
});

test("on the terminal no text of the pane is inactive", async ($, on) => {
  fakeChat(on, sampleChat());
  await startChat($, "terminal");

  const pane = await mountDetails($, "terminal");

  expect((await pane.findAll({ type: "Text" })).filter((text) => text.props.color === QUIET_COLOR)).toEqual([]);
  await pane.unmount();
});

test("off the terminal the cards sit in pairs, and the tracking lines sit in one card", async ($, on) => {
  fakeChat(on, layoutChat());
  await startChat($, "vscode");

  const pane = await mountDetails($, "vscode");
  const boxes = await pane.findAll({ type: "Box" });
  const pairs = boxes.filter((box) => box.children.some(isCard));
  const cards = boxes.filter((box) => box.props.borderStyle === "round");

  expect(pairs.map((pair) => pair.children.filter(isCard).length)).toEqual([2, 2]);
  expect(pairs.filter((pair) => pair.props.flexWrap !== "wrap")).toEqual([]);
  expect(cards).toHaveLength(6);
  expect(cards.find((card) => card.text.includes("Saved by compacting"))?.props.paddingY).toBe(CARD_PADDING_ROWS);
  expect(await pane.find({ type: "Text", text: "Saved by compacting" })).toBeDefined();
  await pane.unmount();
});

const layoutChat = (): FakeChat => {
  const chat = sampleChat();

  chat.keptBefore.tracking = TRACKING;

  return chat;
};

const boxesHolding = async (pane: MountedDetails, text: string): Promise<FoundElement[]> => {
  const boxes = await pane.findAll({ type: "Box" });

  return boxes.filter((box) => box.props.flexWrap === "nowrap" && box.text.includes(text));
};

test("on vscode the rows stand apart, the cards share a row evenly, and a label row never wraps", async ($, on) => {
  fakeChat(on, layoutChat());
  await startChat($, "vscode");

  const pane = await mountDetails($, "vscode", { bodyColumns: 40 });
  const boxes = await pane.findAll({ type: "Box" });
  const cards = boxes.filter((box) => box.props.width === CARD_BASE_COLUMNS);
  const columns = boxes.filter((box) => box.props.flexDirection === "column");
  const settings = columns.find((box) => box.text.includes(MODE_SETTING_LABEL) && !box.text.includes(PROMPTS_HEADING));
  const prompts = columns.find((box) => box.text.startsWith(PROMPTS_HEADING));
  const graphCard = boxes.find((box) => box.props.borderStyle === "round" && box.text.includes(CHART_HEADING));

  expect(cards).toHaveLength(4);
  expect(cards.filter((card) => card.props.flexGrow !== 1)).toEqual([]);
  expect(cards.filter((card) => card.props.rowGap !== TIGHT_ROW_GAP)).toEqual([]);
  expect(await boxesHolding(pane, SAMPLE_PROMPTS[0]?.text ?? "")).toHaveLength(1);
  expect(await boxesHolding(pane, "Idle compact")).toHaveLength(1);
  expect(await boxesHolding(pane, "Saved by compacting")).toHaveLength(1);
  expect(boxes[0]?.props.rowGap).toBe(SECTION_GAP);
  expect(settings?.props.rowGap).toBe(ROW_GAP);
  expect(prompts?.props.rowGap).toBe(TIGHT_ROW_GAP);
  expect(graphCard?.props.rowGap).toBe(ROW_GAP);
  expect(graphCard?.text.startsWith(CHART_HEADING)).toBe(true);
  await pane.unmount();
});

test("on the terminal the pane's rows keep no gap, and a cell where two parts meet has a background", async (
  $,
  on,
) => {
  fakeChat(on, layoutChat());
  await startChat($, "terminal");

  const pane = await mountDetails($, "terminal");
  const boxes = await pane.findAll({ type: "Box" });
  const texts = await pane.findAll({ type: "Text" });

  expect(boxes.map((box) => box.props.rowGap).filter((gap) => gap !== undefined)).toEqual([2]);
  expect((await pane.find({ type: "Button", key: DETAILS_ACTIONS.COMPACT_NOW }))?.props.variant).toBe("primary");
  expect(texts.filter((text) => text.props.backgroundColor !== undefined).map((text) => text.text)).toContain("▄▄");
  await pane.unmount();
});
