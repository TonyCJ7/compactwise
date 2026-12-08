import { expect, test } from "claude-code/testing";
import type { RenderSurface } from "claude-code";

import { CHECK_STATUSES, DROP_REASONS } from "../constants/check.constants";
import { CHART_HEADING } from "../constants/chart.constants";
import { AUTO_COMPACT_MODES } from "../constants/store.constants";
import {
  AUTO_COMPACT_NOTICE,
  DETAILS_LABEL,
  DETAILS_PANE_ID,
  MODE_LABELS,
  NO_PROMPTS_TEXT,
} from "../constants/view.constants";
import { mountBand } from "../utils/band.test.utils";
import { costChartAlt, readCostChart } from "../utils/chart.utils";
import { SUMMARY, fakeChat, keptPromptsOf, keptTrackingOf, sendPrompt, startSession } from "../utils/chat.test.utils";
import { mountDetails } from "../utils/details.test.utils";
import { toCompactedSizes, toPrompts } from "../utils/kept.utils";
import { expectDollars } from "../utils/money.test.utils";
import {
  ALL_DONE_MS,
  COMPACTING_MODEL,
  FIRST_PROMPT,
  NEW_PROMPT,
  enteredTexts,
  setUp,
  typePrompt,
  typeToEnd,
} from "../utils/submit.test.utils";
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
  expectDollars(prompts[0]?.parts?.cacheRead ?? Number.NaN, 0.005);
  expectDollars(prompts[0]?.parts?.cacheWrite ?? Number.NaN, 1.2);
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

  expect(await band.find({ type: "Text", text: "next prompt budget ~28 requests · compact if more" })).toBeDefined();
  await band.unmount();
  await sendPrompt($, "four", "And the tests");

  const prompts = toPrompts(chat.kept.promptLog?.value);

  expect(prompts.map((prompt) => prompt.text)).toEqual(["Carry on", "And the tests"]);
  expect(prompts[0]).toEqual({
    ...KEPT_PROMPT,
    parts: null,
  });
  expectDollars(prompts[1]?.parts?.cacheRead ?? Number.NaN, 0.08);
});

test("\"Details\" opens the pane, which lists the finished prompts with their cost", async ($, on) => {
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

const SURFACES: RenderSurface[] = ["terminal", "vscode"];
const SAVED_LABEL = "Saved by compacting";
const CHART_SHAPES = /<(rect|path) /g;

SURFACES.forEach((surface) => {
  test(`on ${surface}, the graph has a column per prompt, adds up to the list, and goes with a compact`, async (
    $,
    on,
  ) => {
    const chat: FakeChat = {
      model: MODEL,
      tokens: 400000,
      writtenTokens: 50000,
      keptBefore: {},
      kept: {},
    };

    fakeChat(on, chat);
    await startSession($, surface);
    await sendPrompt($, "one", "Rename the parser's entry point", 2);
    await sendPrompt($, "two", "Now update the README");

    const prompts = keptPromptsOf(chat);
    const chart = readCostChart(prompts);

    expect(prompts).toHaveLength(2);
    expect(chart?.columns).toHaveLength(2);

    chart?.columns.forEach((column, index) => {
      const partsTotal = column.segments.reduce((sum, segment) => sum + segment.dollars, 0);

      expect(column.segments.length).toBeGreaterThan(1);
      expectDollars(partsTotal, prompts[index]?.dollars ?? Number.NaN);
    });

    const pane = await mountDetails($, surface);
    const texts = (await pane.findAll({ type: "Text" })).map((text) => text.text);
    const images = await pane.findAll({ type: "Svg" });
    const graphs = images.filter((image) => String(image.props.alt).startsWith(CHART_HEADING));

    expect(texts).toContain(`since the last compact · ${chart?.total}`);

    if (surface === "terminal") {
      expect(images).toEqual([]);
      expect(texts).toContain(" 1");
      expect(texts).toContain(" 2");
      expect(texts).not.toContain(" 3");
    } else {
      expect(graphs).toHaveLength(1);
      expect(graphs[0]?.props.alt).toBe(chart === null ? "" : costChartAlt(chart));
      expect(String(graphs[0]?.props.source).match(CHART_SHAPES)).toHaveLength(
        (chart?.columns ?? []).reduce((sum, column) => sum + column.segments.length, 0),
      );
    }

    await pane.unmount();
    await $.session.compact({ trigger: "manual", messages: SUMMARY });

    const emptied = await mountDetails($, surface);
    const emptiedTexts = (await emptied.findAll({ type: "Text" })).map((text) => text.text);
    const emptiedImages = await emptied.findAll({ type: "Svg" });

    expect(keptPromptsOf(chat)).toEqual([]);
    expect(emptiedTexts).toContain(NO_PROMPTS_TEXT);
    expect(emptiedTexts).not.toContain(CHART_HEADING);
    expect(emptiedImages.filter((image) => String(image.props.alt).startsWith(CHART_HEADING))).toEqual([]);
    await emptied.unmount();
  });
});

SURFACES.forEach((surface) => {
  test(`on ${surface}, a chat past its budget asks once, then compacts for a new task and sends it once`, async (
    $,
    on,
  ) => {
    const run = setUp(on, null, COMPACTING_MODEL, 0);

    await $.session.start({ cwd: "/", surface, isInteractive: true });
    await typeToEnd($, run, FIRST_PROMPT);

    const band = await mountBand($, surface);

    expect(await band.find({ type: "Text", text: AUTO_COMPACT_NOTICE })).toBeDefined();
    expect(enteredTexts(run)).toEqual([FIRST_PROMPT]);
    expect(run.model.calls).toEqual([]);
    await band.press({ key: MODE_LABELS[AUTO_COMPACT_MODES.AUTO] });
    await band.unmount();

    const submitting = typePrompt($, NEW_PROMPT);

    await run.clock.advance(ALL_DONE_MS);

    expect(await submitting).toEqual({ drop: DROP_REASONS.COMPACTING });
    expect(enteredTexts(run)).toEqual([FIRST_PROMPT, NEW_PROMPT]);
    expect(run.chat.compactInstructions).toHaveLength(1);
    expect(run.chat.kept.checkStatus?.value).toBe(CHECK_STATUSES.IDLE);
    expect(run.toasts).toEqual([]);

    const tracking = keptTrackingOf(run.chat);

    expect(tracking.compactionCount).toBe(1);
    expect(tracking.checkCount).toBe(1);

    const pane = await mountDetails($, surface);

    expect(await pane.find({ type: "Text", text: SAVED_LABEL })).toBeDefined();
    expect(await pane.find({ type: "Text", text: "-$0.48 this chat · 1 compaction" })).toBeDefined();
    expect(await pane.find({ type: "Text", text: "Checks" })).toBeDefined();
    expect(await pane.find({ type: "Text", text: "1 · typical wait 2.0 s · $0.00" })).toBeDefined();
    await pane.unmount();
  });
});
