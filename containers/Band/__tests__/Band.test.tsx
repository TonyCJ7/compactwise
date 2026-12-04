import { expect, test } from "claude-code/testing";
import type { Engine } from "claude-code/testing";
import type { On, RenderSurface } from "claude-code";

import { LIFETIME_MS, MINUTE_MS } from "../../../constants/cache.constants";
import { CACHE_LIFETIMES } from "../../../constants/price.constants";
import { LEVEL_COLORS, LEVELS, TERMINAL_BAR_TRACK, TERMINAL_LEVEL_COLORS } from "../../../constants/view.constants";
import { mountBand } from "../../../utils/band.test.utils";
import { FAKE_SESSION, fakeChat, sendPrompt } from "../../../utils/chat.test.utils";
import type { FakeChat } from "../../../types/chat.test.types";

const SURFACES = ["terminal", "vscode"] as const;
const FILLED_CELLS = /^[█▏▎▍▌▋▊▉ ]{30}$/;
const SURFACE_COLORS = [
  ["terminal", TERMINAL_LEVEL_COLORS],
  ["vscode", LEVEL_COLORS],
] as const;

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
  expect((await band.find({ type: "Text", text: "400K of 1M · 40%" }))?.props.color).toBe(LEVEL_COLORS[LEVELS.CALM]);
  await band.unmount();
});

test("every text of the band uses theme keys on the terminal and raw colours in the editor", async ($, on) => {
  const chat = chatAt(920000);

  fakeChat(on, chat);
  answerMeasure(on);

  for (const [surface, colors] of SURFACE_COLORS) {
    await startChat($, surface);
    await measureCache($, chat, FAKE_SESSION.now + 42 * MINUTE_MS);

    const band = await mountBand($, surface);

    expect((await band.find({ type: "Text", text: /1h cache 42m/ }))?.props.color).toBe(colors[LEVELS.CALM]);
    expect((await band.find({ type: "Text", text: "920K of 1M · 92%" }))?.props.color).toBe(colors[LEVELS.PAST]);
    expect((await band.find({ type: "Text", text: "$0.18/req" }))?.props.color).toBe(colors[LEVELS.NOTE]);
    expect((await band.find({ type: "Text", text: "Context is 92% full. Auto-compact is close." }))?.props.color)
      .toBe(colors[LEVELS.PAST]);
    await band.unmount();
  }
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
      expect(stacks.filter((box) => box.props.rowGap === undefined)).toEqual([]);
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
      expect(await band.find({ type: "Text", text: "Context is 123% full. Auto-compact is close." })).toBeDefined();
      expect(rows.length).toBeGreaterThan(0);
      expect(texts.filter((text) => text.props.wrap !== undefined || text.props.maxLines !== undefined)).toEqual([]);
      expect(rows.filter((box) => box.children.length > 1 && box.props.flexWrap !== "wrap")).toEqual([]);
      await band.unmount();
    }
  },
);
