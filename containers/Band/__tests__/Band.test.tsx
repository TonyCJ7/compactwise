import { expect, mock, test } from "claude-code/testing";
import type { Engine } from "claude-code/testing";
import type { On, RenderSurface } from "claude-code";

import { DAY_MS, LIFETIME_MS, MINUTE_MS } from "../../../constants/cache.constants";
import { CACHE_LIFETIMES } from "../../../constants/price.constants";
import { COMPACT_INSTRUCTIONS, COMPACT_KINDS } from "../../../constants/compact.constants";
import { EMPTY_TURN } from "../../../constants/prompt.constants";
import {
  ACCENT_COLOR,
  COMPACT_NOW_LABEL,
  COMPACT_THEN_SEND_LABEL,
  DETAILS_LABEL,
  DETAILS_PANE_ID,
  DETAILS_PANE_TITLE,
  LEVEL_COLORS,
  LEVELS,
  QUIET_COLOR,
  ROW_GAP,
  SEND_AS_IS_LABEL,
  SETTLE_MS,
  TERMINAL_BAR_TRACK,
  TERMINAL_LEVEL_COLORS,
  TICK_MS,
} from "../../../constants/view.constants";
import { SETTINGS_KEY } from "../../../constants/store.constants";
import { mountBand } from "../../../utils/band.test.utils";
import { FAKE_SESSION, SUMMARY, fakeChat, sendPrompt } from "../../../utils/chat.test.utils";
import { dotAfter, mountDetails } from "../../../utils/details.test.utils";
import type { FakeChat } from "../../../types/chat.test.types";
import type { ModSettings } from "../../../types/state.types";

const SURFACES = ["terminal", "vscode"] as const;
const FILLED_CELLS = /^[█▏▎▍▌▋▊▉ ]{30}$/;
const RESUMED_AT = 5000000000;
const COMPACTED_SIZES = {
  contextTokens: 100000,
  writtenTokens: 75000,
};
const ESTIMATED_FIGURE = /^~/;

const chatAt = (tokens: number, model = "claude-fable-5-2"): FakeChat => ({
  model,
  tokens,
  keptBefore: {},
  kept: {},
});

const startChat = async ($: Engine, surface: RenderSurface): Promise<void> => {
  await $.session.start({ cwd: "/", surface, isInteractive: true });
  await sendPrompt($, `on-${surface}`, "Rename the parser's entry point");
};

const KEPT_PROMPT = {
  ...EMPTY_TURN,
  text: "go",
  requests: 1,
};

const resumedChat = (keptExpiresAt: number): FakeChat => ({
  ...chatAt(400000),
  now: RESUMED_AT,
  keptBefore: {
    cache: {
      lifetime: CACHE_LIFETIMES.ONE_HOUR,
      expiresAt: keptExpiresAt,
      isWarm: true,
    },
    promptLog: [KEPT_PROMPT],
  },
});

const resumeChat = async ($: Engine): Promise<void> => {
  await $.session.start({ cwd: "/", surface: "terminal", isInteractive: true });
};

const settlingChat = (on: On): FakeChat => ({
  ...chatAt(66000),
  estimatedTokens: 55000,
  clock: mock.clock(on, { now: FAKE_SESSION.now }),
});

const expectFigure = async ($: Engine, figure: string): Promise<void> => {
  const band = await mountBand($, "terminal");

  expect(await band.find({ type: "Text", text: figure })).toBeDefined();
  await band.unmount();
};

const answerMeasure = (on: On): void => {
  on("session.measure", (_, e) => ({ changed: e.changed }));
};

const measureCache = async ($: Engine, chat: FakeChat, expiresAt: number): Promise<void> => {
  await $.session.measure({
    context: {
      window: FAKE_SESSION.window,
      tokens: chat.tokens,
    },
    rateLimits: [],
    promptCache: {
      isWarm: true,
      expiresAt,
      ttl: CACHE_LIFETIMES.ONE_HOUR,
    },
    changed: ["promptCache"],
  });
};

test("the band shows the context figure and the cost of a request on the terminal and in the editor", async ($, on) => {
  fakeChat(on, chatAt(400000));

  for (const surface of SURFACES) {
    await startChat($, surface);

    const band = await mountBand($, surface);

    expect(await band.find({ type: "Text", text: "400K of 1M · 40%" })).toBeDefined();
    expect(await band.find({ type: "Text", text: "$0.08/req" })).toBeDefined();
    await band.unmount();
  }
});

test("the terminal draws the bar from text cells in theme colours", async ($, on) => {
  fakeChat(on, chatAt(400000));
  await startChat($, "terminal");

  const band = await mountBand($, "terminal");
  const bar = await band.find({ type: "Text", text: FILLED_CELLS });

  expect(bar?.text).toBe("████████████".padEnd(30));
  expect(bar?.props).toMatchObject({
    color: TERMINAL_LEVEL_COLORS[LEVELS.CALM],
    backgroundColor: TERMINAL_BAR_TRACK,
  });
  expect((await band.find({ type: "Text", text: "400K of 1M · 40%" }))?.props.color).toBe(
    TERMINAL_LEVEL_COLORS[LEVELS.CALM],
  );
  await band.unmount();
});

test("the editor draws the bar as an image in raw colours", async ($, on) => {
  fakeChat(on, chatAt(400000));
  await startChat($, "vscode");

  const band = await mountBand($, "vscode");
  const image = await band.find({ type: "Svg" });

  expect(image?.props.alt).toBe("Context 400K of 1M · 40%");
  expect(String(image?.props.source)).toContain(`width="40.00%"`);
  expect(String(image?.props.source)).toContain(`fill="${LEVEL_COLORS[LEVELS.CALM]}"`);
  expect(await band.find({ type: "Text", text: FILLED_CELLS })).toBeUndefined();
  expect((await band.find({ type: "Text", text: "400K of 1M · 40%" }))?.props.color).toBeUndefined();
  await band.unmount();
});

test("every text of the band uses theme keys on the terminal", async ($, on) => {
  const chat = chatAt(920000);

  fakeChat(on, chat);
  answerMeasure(on);
  await startChat($, "terminal");
  await measureCache($, chat, FAKE_SESSION.now + 42 * MINUTE_MS);

  const band = await mountBand($, "terminal");
  const colors = TERMINAL_LEVEL_COLORS;

  expect((await band.find({ type: "Text", text: /1h cache 42m/ }))?.props.color).toBe(colors[LEVELS.CALM]);
  expect((await band.find({ type: "Text", text: "920K of 1M · 92%" }))?.props.color).toBe(colors[LEVELS.PAST]);
  expect((await band.find({ type: "Text", text: "$0.18/req" }))?.props.color).toBe(colors[LEVELS.NOTE]);
  expect((await band.find({ type: "Text", text: "Context is 92% full." }))?.props.color)
    .toBe(colors[LEVELS.PAST]);
  await band.unmount();
});

test("in the editor a level is a dot in its raw colour, and the texts keep the text colour", async ($, on) => {
  const chat = chatAt(920000);

  fakeChat(on, chat);
  answerMeasure(on);
  await startChat($, "vscode");
  await measureCache($, chat, FAKE_SESSION.now + 42 * MINUTE_MS);

  const band = await mountBand($, "vscode");
  const texts = await band.findAll({ type: "Text" });

  expect((await band.find({ type: "Text", text: /1h cache 42m/ }))?.props.color).toBeUndefined();
  expect(dotAfter(texts, "1h cache 42m")?.props.color).toBe(LEVEL_COLORS[LEVELS.CALM]);
  expect((await band.find({ type: "Text", text: "920K of 1M · 92%" }))?.props.color).toBeUndefined();
  expect((await band.find({ type: "Text", text: "$0.18/req" }))?.props.color).toBeUndefined();
  expect(dotAfter(texts, "$0.18/req")).toBeNull();
  expect((await band.find({ type: "Text", text: "Context is 92% full." }))?.props.color).toBeUndefined();
  expect(dotAfter(texts, "Context is 92% full.")?.props.color).toBe(LEVEL_COLORS[LEVELS.PAST]);
  await band.unmount();
});

test("the cache part is drawn from the engine's cache reading", async ($, on) => {
  const chat = chatAt(400000);

  fakeChat(on, chat);
  answerMeasure(on);
  await startChat($, "vscode");
  await measureCache($, chat, FAKE_SESSION.now + 42 * MINUTE_MS);

  const band = await mountBand($, "vscode");

  expect(await band.find({ type: "Text", text: /1h cache 42m/ })).toBeDefined();
  await band.unmount();
});

test("the cache countdown starts from the full lifetime when a request lands after the clock moved", async ($, on) => {
  const chat = chatAt(400000);

  fakeChat(on, chat);
  answerMeasure(on);
  await startChat($, "terminal");
  chat.now = FAKE_SESSION.now + 30 * MINUTE_MS;
  await measureCache($, chat, chat.now + LIFETIME_MS[CACHE_LIFETIMES.ONE_HOUR]);

  const band = await mountBand($, "terminal");

  expect(await band.find({ type: "Text", text: /1h cache 60m/ })).toBeDefined();
  await band.unmount();
});

test("the band gives way while the window is unknown and while a survey shows", async ($, on) => {
  fakeChat(on, chatAt(400000));

  const beforeStart = await mountBand($, "terminal");

  expect(await beforeStart.keepsBeneath()).toBe(true);
  expect(await beforeStart.find({ type: "Text" })).toBeUndefined();
  await beforeStart.unmount();

  await startChat($, "terminal");

  const underSurvey = await mountBand($, "terminal", { hasSurvey: true });

  expect(await underSurvey.keepsBeneath()).toBe(true);
  expect(await underSurvey.find({ type: "Text" })).toBeUndefined();
  await underSurvey.unmount();
});

test("off the terminal the band's wrapping rows keep a small gap, and the terminal has none", async ($, on) => {
  fakeChat(on, chatAt(920000));

  for (const surface of SURFACES) {
    await startChat($, surface);

    const band = await mountBand($, surface);
    const boxes = await band.findAll({ type: "Box" });
    const stacks = boxes.filter((box) => box.props.flexDirection === "column" || box.props.flexWrap === "wrap");

    expect(stacks.length).toBeGreaterThan(0);

    if (surface === "terminal") {
      expect(boxes.filter((box) => box.props.rowGap !== undefined)).toEqual([]);
    } else {
      expect(stacks.filter((box) => box.props.rowGap !== ROW_GAP)).toEqual([]);
    }

    await band.unmount();
  }
});

test(
  "the longest row wraps at 40 columns and no text is cut",
  { options: { prices: "made-up-model=1/1/200" } },
  async ($, on) => {
    fakeChat(on, chatAt(1234567, "made-up-model"));

    for (const surface of SURFACES) {
      await startChat($, surface);

      const band = await mountBand($, surface, { bodyColumns: 40 });
      const texts = await band.findAll({ type: "Text" });
      const rows = (await band.findAll({ type: "Box" })).filter((box) => box.props.flexDirection !== "column");

      expect(await band.find({ type: "Text", text: "1.23M of 1M · 123%" })).toBeDefined();
      expect(await band.find({ type: "Text", text: "$246.91/req" })).toBeDefined();
      expect(await band.find({ type: "Text", text: "Context is 123% full." })).toBeDefined();
      expect(rows.length).toBeGreaterThan(0);
      expect(texts.filter((text) => text.props.wrap !== undefined || text.props.maxLines !== undefined)).toEqual([]);
      expect(rows.filter((box) => box.children.length > 1 && box.props.flexWrap !== "wrap")).toEqual([]);
      await band.unmount();
    }
  },
);

test("a resumed chat whose kept cache expired days ago shows it before the first prompt", async ($, on) => {
  fakeChat(on, resumedChat(RESUMED_AT - 3 * DAY_MS));
  await resumeChat($);

  const band = await mountBand($, "terminal");
  const notice = "Cache expired 3 days ago: the next prompt rebuilds all 400K, an estimated $6.40 at list price.";

  expect((await band.find({ type: "Text", text: /1h cache expired/ }))?.props.color).toBe(
    TERMINAL_LEVEL_COLORS[LEVELS.PAST],
  );
  expect(await band.find({ type: "Text", text: notice })).toBeDefined();
  await band.unmount();
});

test("a chat closed right after a compact shows no cache and no expiry notice before the first request", async ($, on) => {
  const chat = resumedChat(RESUMED_AT - 3 * DAY_MS);

  chat.keptBefore.promptLog = [];
  fakeChat(on, chat);
  await resumeChat($);

  const band = await mountBand($, "terminal");

  expect(await band.find({ type: "Text", text: /cache|Cache/ })).toBeUndefined();
  expect(await band.find({ type: "Text", text: /400K of 1M/ })).toBeDefined();
  await band.unmount();
});

test("a compact in an open chat hides the cache until the next request, which shows it again", async ($, on) => {
  const chat = chatAt(400000);

  fakeChat(on, chat);
  answerMeasure(on);
  await startChat($, "terminal");
  await measureCache($, chat, FAKE_SESSION.now + 42 * MINUTE_MS);
  await $.session.compact({ trigger: "manual", messages: SUMMARY });

  const compacted = await mountBand($, "terminal");

  expect(await compacted.find({ type: "Text", text: /cache|Cache/ })).toBeUndefined();
  await compacted.unmount();

  chat.promptCache = {
    isWarm: true,
    expiresAt: FAKE_SESSION.now + 60 * MINUTE_MS,
    ttl: CACHE_LIFETIMES.ONE_HOUR,
  };
  await sendPrompt($, "after", "go on");

  const next = await mountBand($, "terminal");

  expect(await next.find({ type: "Text", text: /1h cache 60m/ })).toBeDefined();
  await next.unmount();
});

test("on an expired cache the band draws no budget text, and keeps the expiry notice and \"Compact now\"", async (
  $,
  on,
) => {
  const chat = resumedChat(RESUMED_AT - 3 * DAY_MS);

  chat.keptBefore.compactedSizes = COMPACTED_SIZES;
  fakeChat(on, chat);

  for (const surface of SURFACES) {
    for (const [carriedDollars, hasCompactNow] of [
      [0.6, false],
      [1.65, true],
      [2.52, true],
    ] as const) {
      chat.keptBefore.carriedDollars = carriedDollars;
      await $.session.start({ cwd: "/", surface, isInteractive: true });

      const band = await mountBand($, surface);
      const compact = await band.find({ type: "Button", key: COMPACT_NOW_LABEL });

      expect(await band.find({ type: "Text", text: /next prompt budget|next prompt:|overspent/ })).toBeUndefined();
      expect(await band.find({ type: "Text", text: /Cache expired/ })).toBeDefined();
      expect(compact !== undefined).toBe(hasCompactNow);
      await band.unmount();
    }
  }
});

test("a kept cache time still ahead is marked until the engine measures the cache", async ($, on) => {
  const chat = resumedChat(RESUMED_AT + 12 * MINUTE_MS);

  fakeChat(on, chat);
  answerMeasure(on);
  await resumeChat($);

  const resumed = await mountBand($, "terminal");

  expect(await resumed.find({ type: "Text", text: /1h cache ~12m/ })).toBeDefined();
  await resumed.unmount();
  await measureCache($, chat, RESUMED_AT + 42 * MINUTE_MS);

  const measured = await mountBand($, "terminal");

  expect(await measured.find({ type: "Text", text: /1h cache 42m/ })).toBeDefined();
  expect(await measured.find({ type: "Text", text: /~/ })).toBeUndefined();
  await measured.unmount();
});

test("the engine's own cache reading at the start wins over the kept one", async ($, on) => {
  const chat = resumedChat(RESUMED_AT - 3 * DAY_MS);

  chat.promptCache = {
    isWarm: true,
    expiresAt: RESUMED_AT + 42 * MINUTE_MS,
    ttl: CACHE_LIFETIMES.ONE_HOUR,
  };
  fakeChat(on, chat);
  await resumeChat($);

  const band = await mountBand($, "terminal");

  expect(await band.find({ type: "Text", text: /1h cache 42m/ })).toBeDefined();
  expect(await band.find({ type: "Text", text: /expired|~/ })).toBeUndefined();
  await band.unmount();
});

test("a kept cache reading of another shape is read as no reading", async ($, on) => {
  const chat = resumedChat(RESUMED_AT - 3 * DAY_MS);

  chat.keptBefore.cache = {
    lifetime: "2h",
    expiresAt: RESUMED_AT - 3 * DAY_MS,
    isWarm: true,
  };
  fakeChat(on, chat);
  await resumeChat($);

  const band = await mountBand($, "terminal");

  expect(await band.find({ type: "Text", text: "400K of 1M · 40%" })).toBeDefined();
  expect(await band.find({ type: "Text", text: /cache/i })).toBeUndefined();
  await band.unmount();
});

test("a chat with no kept cache and no reading has no cache part", async ($, on) => {
  fakeChat(on, chatAt(400000));
  await resumeChat($);

  const band = await mountBand($, "terminal");

  expect(await band.find({ type: "Text", text: "400K of 1M · 40%" })).toBeDefined();
  expect(await band.find({ type: "Text", text: /cache/ })).toBeUndefined();
  await band.unmount();
});

test("an estimated size is marked until a request measures it, and again after a compaction", async ($, on) => {
  const chat: FakeChat = {
    ...chatAt(70400),
    estimatedTokens: 60200,
  };

  fakeChat(on, chat);
  answerMeasure(on);
  await resumeChat($);

  const estimated = await mountBand($, "terminal");

  expect(await estimated.find({ type: "Text", text: "~60.2K of 1M · 6%" })).toBeDefined();
  expect(await estimated.find({ type: "Text", text: "$0.01/req" })).toBeDefined();
  await estimated.unmount();
  await sendPrompt($, "one", "Rename the parser's entry point");

  const measured = await mountBand($, "terminal");

  expect(await measured.find({ type: "Text", text: "70.4K of 1M · 7%" })).toBeDefined();
  expect(await measured.find({ type: "Text", text: ESTIMATED_FIGURE })).toBeUndefined();
  await measured.unmount();
  await $.session.compact({ trigger: "manual", messages: SUMMARY });

  const compacted = await mountBand($, "terminal");

  expect(await compacted.find({ type: "Text", text: ESTIMATED_FIGURE })).toBeDefined();
  await compacted.unmount();
  await $.session.measure({
    context: {
      window: FAKE_SESSION.window,
      tokens: 50000,
    },
    rateLimits: [],
    changed: ["context"],
  });

  const measuredByEngine = await mountBand($, "terminal");

  expect(await measuredByEngine.find({ type: "Text", text: "50K of 1M · 5%" })).toBeDefined();
  expect(await measuredByEngine.find({ type: "Text", text: ESTIMATED_FIGURE })).toBeUndefined();
  await measuredByEngine.unmount();
  await $.session.compact({ trigger: "manual", messages: SUMMARY });
  await sendPrompt($, "two", "Carry on");

  const afterRequest = await mountBand($, "terminal");

  expect(await afterRequest.find({ type: "Text", text: ESTIMATED_FIGURE })).toBeUndefined();
  await afterRequest.unmount();
});

test("the size is read again once the start has settled, and keeps its mark", async ($, on) => {
  const chat = settlingChat(on);

  fakeChat(on, chat);
  await resumeChat($);
  await expectFigure($, "~55K of 1M · 6%");
  chat.estimatedTokens = 64000;
  await chat.clock?.advance(SETTLE_MS - 1);
  await expectFigure($, "~55K of 1M · 6%");
  await chat.clock?.advance(1);
  await expectFigure($, "~64K of 1M · 6%");
});

test("a request answered before the start has settled keeps its measured size", async ($, on) => {
  const chat = settlingChat(on);

  fakeChat(on, chat);
  await resumeChat($);
  await sendPrompt($, "one", "Rename the parser's entry point");
  chat.estimatedTokens = 64000;
  await chat.clock?.advance(SETTLE_MS);

  const band = await mountBand($, "terminal");

  expect(await band.find({ type: "Text", text: "66K of 1M · 7%" })).toBeDefined();
  expect(await band.find({ type: "Text", text: ESTIMATED_FIGURE })).toBeUndefined();
  await band.unmount();
});

test("the minute tick reads an estimated size again", async ($, on) => {
  const chat = settlingChat(on);

  fakeChat(on, chat);
  await resumeChat($);
  await chat.clock?.advance(SETTLE_MS);
  await expectFigure($, "~55K of 1M · 6%");
  chat.estimatedTokens = 64000;
  await chat.clock?.advance(TICK_MS - SETTLE_MS);
  await expectFigure($, "~64K of 1M · 6%");
});

const overspentChat = (): FakeChat => ({
  ...chatAt(400000),
  keptBefore: {
    compactedSizes: COMPACTED_SIZES,
    carriedDollars: 2.52,
  },
});

for (const surface of SURFACES) {
  test(`"Compact now" on ${surface} compacts the chat once and sets carried to 0`, async ($, on) => {
    const chat = overspentChat();

    fakeChat(on, chat);
    await $.session.start({ cwd: "/", surface, isInteractive: true });

    const band = await mountBand($, surface);

    expect(await band.find({ type: "Text", text: "overspent $0.84" })).toBeDefined();
    await band.press({ key: COMPACT_NOW_LABEL });

    expect(chat.compactInstructions).toEqual([COMPACT_INSTRUCTIONS[COMPACT_KINDS.NOW]]);
    expect(chat.kept.carriedDollars).toEqual({ value: 0, hasLasts: true });
    expect(await band.find({ type: "Button", key: COMPACT_NOW_LABEL })).toBeUndefined();
    await band.unmount();
  });
}

test("kept sizes of a wrong shape give no budget part", async ($, on) => {
  const chat: FakeChat = {
    ...chatAt(400000),
    keptBefore: {
      compactedSizes: {
        ...COMPACTED_SIZES,
        contextTokens: "100000",
      },
    },
  };

  fakeChat(on, chat);
  await resumeChat($);

  const band = await mountBand($, "terminal");

  expect(await band.find({ type: "Text", text: "400K of 1M · 40%" })).toBeDefined();
  expect(await band.find({ type: "Text", text: /next prompt|overspent/ })).toBeUndefined();
  await band.unmount();
});

test("\"Details\" opens the details pane on both surfaces", async ($, on) => {
  const opened: string[] = [];

  fakeChat(on, chatAt(400000));
  on("ui.open", (_, e) => {
    opened.push(`${e.id} ${e.title ?? ""} ${String(e.focus)} ${String(e.closeOnEscape)}`);

    return { value: { isPlaced: true } };
  });

  for (const surface of SURFACES) {
    await startChat($, surface);

    const band = await mountBand($, surface);

    await band.press({ key: DETAILS_LABEL });
    await band.unmount();
  }

  expect(opened).toEqual([
    `${DETAILS_PANE_ID} ${DETAILS_PANE_TITLE} true true`,
    `${DETAILS_PANE_ID} ${DETAILS_PANE_TITLE} true true`,
  ]);
});

test("on the terminal \"Details\" keeps its label as its key and takes the keyboard", async ($, on) => {
  fakeChat(on, chatAt(400000));
  await startChat($, "terminal");

  const band = await mountBand($, "terminal");
  const details = await band.find({ type: "Button", key: DETAILS_LABEL });

  expect(details?.props.label).toBe(DETAILS_LABEL);
  expect(details?.props.autoFocus).toBe(true);
  await band.unmount();
});

test("\"Details\" opens the pane with the switch the store holds, after another chat turned it on", async (
  $,
  on,
) => {
  let stored: ModSettings = {
    mode: null,
    isIdleCompactOn: false,
  };

  on("store.get", { key: SETTINGS_KEY }, () => ({ value: stored }));
  on("ui.open", () => ({ value: { isPlaced: true } }));
  fakeChat(on, chatAt(400000));
  await startChat($, "terminal");
  stored = {
    mode: null,
    isIdleCompactOn: true,
  };

  const band = await mountBand($, "terminal");

  await band.press({ key: DETAILS_LABEL });
  await band.unmount();

  const pane = await mountDetails($, "terminal");

  expect(await pane.find({ type: "Button", text: "[x] Compact 2 minutes before the cache expires" })).toBeDefined();
  await pane.unmount();
});

const AUTO_COMPACT_NOTICE_START = /^When your budget for this chat is used up, Compactwise can compact the chat/;
const MODE_LABELS_IN_ORDER = ["Off", "Ask me each time", "Compact automatically"];

const askingChat = (): FakeChat => ({
  ...chatAt(400000),
  keptBefore: {
    isQuestionShown: true,
  },
});

test("while the one-time question is shown, the band draws the notice and three choices keyed by label", async (
  $,
  on,
) => {
  fakeChat(on, askingChat());

  for (const surface of SURFACES) {
    await $.session.start({ cwd: "/", surface, isInteractive: true });

    const band = await mountBand($, surface, { bodyColumns: 40 });
    const notice = await band.find({ type: "Text", text: AUTO_COMPACT_NOTICE_START });
    const choiceRows = (await band.findAll({ type: "Box" })).filter((box) => box.props.flexWrap === "wrap");

    expect(notice?.props).toMatchObject({
      size: "caption",
      color: surface === "terminal"
        ? TERMINAL_LEVEL_COLORS[LEVELS.NOTE]
        : QUIET_COLOR,
    });
    expect(notice?.props.weight).toBeUndefined();
    expect(notice?.props.wrap).toBeUndefined();
    expect(notice?.props.maxLines).toBeUndefined();

    for (const label of MODE_LABELS_IN_ORDER) {
      expect(await band.find({ type: "Button", key: label })).toBeDefined();
    }

    expect(choiceRows.at(-1)?.children).toHaveLength(3);
    await band.unmount();
  }
});

test("the band asks nothing while the question is not shown", async ($, on) => {
  fakeChat(on, chatAt(400000));
  await startChat($, "terminal");

  const band = await mountBand($, "terminal");

  expect(await band.find({ type: "Text", text: AUTO_COMPACT_NOTICE_START })).toBeUndefined();
  expect(await band.find({ type: "Button", key: "Ask me each time" })).toBeUndefined();
  await band.unmount();
});

test("the band asks nothing when a mode is already stored", async ($, on) => {
  const chat: FakeChat = {
    ...askingChat(),
    store: {
      [SETTINGS_KEY]: {
        mode: "off",
        isIdleCompactOn: false,
      },
    },
  };

  fakeChat(on, chat);
  await $.session.start({ cwd: "/", surface: "terminal", isInteractive: true });

  const band = await mountBand($, "terminal");

  expect(await band.find({ type: "Text", text: AUTO_COMPACT_NOTICE_START })).toBeUndefined();
  expect(await band.find({ type: "Button", key: "Off" })).toBeUndefined();
  await band.unmount();
});

test("\"Ask me each time\" in the band saves the mode for all chats and hides the question", async ($, on) => {
  const chat = askingChat();

  fakeChat(on, chat);
  await $.session.start({ cwd: "/", surface: "terminal", isInteractive: true });

  const asking = await mountBand($, "terminal");

  await asking.press({ key: "Ask me each time" });
  await asking.unmount();

  const answered = await mountBand($, "terminal");

  expect(chat.store?.[SETTINGS_KEY]).toEqual({
    mode: "ask",
    isIdleCompactOn: false,
  });
  expect(chat.kept.isQuestionShown).toEqual({ value: false, hasLasts: false });
  expect(await answered.find({ type: "Text", text: AUTO_COMPACT_NOTICE_START })).toBeUndefined();
  expect(await answered.find({ type: "Button", key: "Ask me each time" })).toBeUndefined();
  await answered.unmount();
});

test("on the terminal \"Details\" keeps the keyboard while the question is shown", async ($, on) => {
  fakeChat(on, askingChat());
  await $.session.start({ cwd: "/", surface: "terminal", isInteractive: true });

  const band = await mountBand($, "terminal");
  const buttons = await band.findAll({ type: "Button" });

  expect(buttons[0]?.key).toBe(DETAILS_LABEL);
  expect(buttons.map((button) => button.key)).toEqual([DETAILS_LABEL, ...MODE_LABELS_IN_ORDER]);
  await band.unmount();
});

const budgetChat = (carriedDollars: number): FakeChat => ({
  ...chatAt(400000),
  keptBefore: {
    compactedSizes: COMPACTED_SIZES,
    carriedDollars,
  },
});

const isMainOn = (surface: RenderSurface, props: Record<string, unknown>): boolean => {
  return surface === "terminal"
    ? props.variant === "primary"
    : props.dimColor !== true;
};

test("\"Compact now\" is a main button and \"Details\" a quiet one, on both surfaces", async ($, on) => {
  fakeChat(on, budgetChat(2.52));

  for (const surface of SURFACES) {
    await $.session.start({ cwd: "/", surface, isInteractive: true });

    const band = await mountBand($, surface);
    const compact = await band.find({ type: "Button", key: COMPACT_NOW_LABEL });
    const details = await band.find({ type: "Button", key: DETAILS_LABEL });

    expect(compact?.text).toBe("Compact now");
    expect(isMainOn(surface, compact?.props ?? {})).toBe(true);
    expect(details?.text).toBe("Details");
    expect(isMainOn(surface, details?.props ?? {})).toBe(false);
    await band.unmount();
  }
});

test("\"Compact, then send\" is a main button and \"Send as it is\" a quiet one, on both surfaces", async ($, on) => {
  const chat = chatAt(400000);

  fakeChat(on, chat);

  for (const surface of SURFACES) {
    await $.session.start({ cwd: "/", surface, isInteractive: true });
    chat.keptBefore.checkStatus = "asking";

    const band = await mountBand($, surface);
    const compactFirst = await band.find({ type: "Button", key: COMPACT_THEN_SEND_LABEL });
    const sendAsIs = await band.find({ type: "Button", key: SEND_AS_IS_LABEL });

    expect(isMainOn(surface, compactFirst?.props ?? {})).toBe(true);
    expect(isMainOn(surface, sendAsIs?.props ?? {})).toBe(false);
    await band.unmount();
  }
});

test("no text of the band holds a separator, and the band draws no image but its bar", async ($, on) => {
  const chat = chatAt(920000);

  fakeChat(on, chat);
  answerMeasure(on);

  for (const surface of SURFACES) {
    await startChat($, surface);
    await measureCache($, chat, FAKE_SESSION.now + 42 * MINUTE_MS);

    const band = await mountBand($, surface);
    const images = await band.findAll({ type: "Svg" });

    expect(await band.find({ type: "Text", text: "│" })).toBeUndefined();
    expect(images.map((image) => image.props.alt)).toEqual(surface === "terminal"
      ? []
      : ["Context 920K of 1M · 92%"]);
    await band.unmount();
  }
});

test("on the terminal the band sits in a round border in the accent colour, and in the editor it has none", async (
  $,
  on,
) => {
  fakeChat(on, chatAt(400000));

  for (const surface of SURFACES) {
    await startChat($, surface);

    const band = await mountBand($, surface);
    const root = await band.find({ type: "Box" });

    if (surface === "terminal") {
      expect(root?.props).toMatchObject({
        borderStyle: "round",
        borderColor: ACCENT_COLOR,
        paddingX: 1,
      });
    } else {
      expect(root?.props.borderStyle).toBeUndefined();
    }

    await band.unmount();
  }
});

test("in the editor a calm, a near and a past budget line each have their dot, and a neutral one has none", async (
  $,
  on,
) => {
  const chat = budgetChat(0.6);

  fakeChat(on, chat);

  for (const [carriedDollars, text, level] of [
    [0.6, "next prompt budget ~18 requests · compact if more", LEVELS.CALM],
    [1.2, "next prompt budget ~8 requests · compact if more", LEVELS.NEAR],
    [2.52, "overspent $0.84", LEVELS.PAST],
  ] as const) {
    chat.keptBefore.carriedDollars = carriedDollars;
    await $.session.start({ cwd: "/", surface: "vscode", isInteractive: true });

    const band = await mountBand($, "vscode");
    const texts = await band.findAll({ type: "Text" });

    expect((await band.find({ type: "Text", text }))?.props.color).toBeUndefined();
    expect(dotAfter(texts, text)?.props.color).toBe(LEVEL_COLORS[level]);
    expect(dotAfter(texts, "$0.08/req")).toBeNull();
    await band.unmount();
  }
});

test("on the terminal no text of the band is inactive", async ($, on) => {
  fakeChat(on, budgetChat(2.52));
  await startChat($, "terminal");

  const band = await mountBand($, "terminal");

  expect((await band.findAll({ type: "Text" })).filter((text) => text.props.color === QUIET_COLOR)).toEqual([]);
  await band.unmount();
});
