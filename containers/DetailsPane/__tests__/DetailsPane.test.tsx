import { expect, test } from "claude-code/testing";
import type { Engine } from "claude-code/testing";
import type { RenderSurface } from "claude-code";

import { DETAILS_PANE_TITLE, NO_PROMPT_TEXT } from "../../../constants/view.constants";
import { fakeChat } from "../../../utils/chat.test.utils";
import { mountDetails } from "../../../utils/details.test.utils";
import type { FakeChat } from "../../../types/chat.test.types";
import type { PromptRecord } from "../../../types/state.types";

const SURFACES = ["terminal", "vscode"] as const;
const BUDGET_TEXT = "18 requests left · a compact costs $1.68 · carried so far $0.60";
const UNBROKEN_TEXT = "x".repeat(60);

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
    },
    {
      text: "",
      requests: 6,
      dollars: 0.51,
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
