import { expect, test } from "claude-code/testing";
import type { Engine } from "claude-code/testing";
import type { ModelCompleteResult, ModelUsage, SessionPromptCache } from "claude-code";

import {
  BREAK_INSTRUCTIONS,
  CHECK_STATUSES,
  COMPACT_DEFER_MS,
  DROP_REASONS,
  ESTIMATE_INSTRUCTIONS,
} from "../../constants/check.constants";
import { COMPACT_INSTRUCTIONS, COMPACT_KINDS } from "../../constants/compact.constants";
import { CACHE_LIFETIMES } from "../../constants/price.constants";
import { AUTO_COMPACT_MODES } from "../../constants/store.constants";
import {
  ASKING_TEXT,
  AUTO_COMPACT_NOTICE,
  CHECKING_TEXT,
  COMPACT_NOW_LABEL,
  COMPACT_THEN_SEND_LABEL,
  SEND_AS_IS_LABEL,
  TICK_MS,
} from "../../constants/view.constants";
import type { CheckRecord } from "../../types/state.types";
import type { FakeCall, SubmitRun } from "../../types/submit.test.types";
import { mountBand } from "../../utils/band.test.utils";
import { readBudget } from "../../utils/budget.utils";
import { FAKE_SESSION, keptTrackingOf, sendPrompt, startSession } from "../../utils/chat.test.utils";
import { expectDollars } from "../../utils/money.test.utils";
import { budgetedChatAt } from "../../utils/snapshot.test.utils";
import {
  ALL_DONE_MS,
  COMPACT_MS,
  COMPACTING_MODEL,
  FIRST_PROMPT,
  NEW_PROMPT,
  NO_USAGE,
  answered,
  breakOf,
  carriedFor,
  enteredTexts,
  estimateOf,
  modelOf,
  setUp,
  typePrompt,
  typeToEnd,
} from "../../utils/submit.test.utils";

const SECOND_PROMPT = "Also list the release in the README";
const EDITOR_BLOCK = "<ide_selection>The user selected the lines 3 to 3 from /made/up/a.ts:\nconst a = 1;\n\n"
  + "This may or may not be related to the current task.</ide_selection>\n";
const PROMPT_START_CHARACTERS = 2000;

const ESTIMATE_USAGE: ModelUsage = {
  input_tokens: 1000,
  output_tokens: 20,
  cache_read_input_tokens: 0,
  cache_creation_input_tokens: 0,
};
const BREAK_USAGE: ModelUsage = {
  input_tokens: 3000,
  output_tokens: 40,
  cache_read_input_tokens: 0,
  cache_creation_input_tokens: 500,
};
const ESTIMATE_DOLLARS = (1000 * 8 + 20 * 40) / 1000000;
const BREAK_DOLLARS = (3000 * 8 + 40 * 40 + 500 * 16) / 1000000;

const apiError: ModelCompleteResult = {
  isAnswered: false,
  reason: "api-error",
  status: 529,
  error: "overloaded",
  usage: NO_USAGE,
  model: "claude-fable-5-2",
};

const aborted: ModelCompleteResult = {
  isAnswered: false,
  reason: "aborted",
  usage: NO_USAGE,
  model: "claude-fable-5-2",
};

const rejected = (afterMs: number): FakeCall => ({
  result: null,
  afterMs,
});

const statusOf = ({ chat }: SubmitRun): unknown => {
  return chat.kept.checkStatus?.value;
};

const systemsOf = ({ model }: SubmitRun): string[] => {
  return model.calls.map((call) => call.system ?? "");
};

test("the test chat has 8 requests left, and 0 when carried reaches the compact cost", () => {
  expect(readBudget(budgetedChatAt({ carriedDollars: carriedFor(8) }))?.requestsLeft).toBe(8);
  expect(readBudget(budgetedChatAt({ carriedDollars: carriedFor(0) }))?.requestsLeft).toBe(0);
});

test("with no mode stored the prompt enters with no model call, and the band asks the one-time question", async (
  $,
  on,
) => {
  const run = setUp(on, null, COMPACTING_MODEL);

  await startSession($);
  await typeToEnd($, run);

  const band = await mountBand($, "terminal");

  expect(run.model.calls).toEqual([]);
  expect(enteredTexts(run)).toEqual([NEW_PROMPT]);
  expect(run.chat.kept.isQuestionShown?.value).toBe(true);
  expect(await band.find({ type: "Text", text: AUTO_COMPACT_NOTICE })).toBeDefined();
  await band.unmount();
});

test("with the mode off the prompt enters with no model call", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.OFF, COMPACTING_MODEL);

  await startSession($);
  await typeToEnd($, run);

  expect(run.model.calls).toEqual([]);
  expect(enteredTexts(run)).toEqual([NEW_PROMPT]);
  expect(run.chat.kept.isQuestionShown).toBeUndefined();
});

test("a prompt with an attachment, with an @-mention, or a slash command enters with no model call", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, COMPACTING_MODEL);

  await startSession($);
  await typePrompt($, NEW_PROMPT, { attachments: [{ type: "image" }] });
  await typePrompt($, "Read @utils/format.utils.ts and fix it");
  await typePrompt($, "/review", {
    command: {
      name: "review",
      args: "",
    },
  });

  expect(run.model.calls).toEqual([]);
  expect(enteredTexts(run)).toEqual([NEW_PROMPT, "Read @utils/format.utils.ts and fix it", "/review"]);
});

test("mode auto and a break drop the prompt, compact, then send it once as the person's", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, modelOf(estimateOf(9), breakOf(0.9)));

  await startSession($);

  const submitting = typePrompt($, `${EDITOR_BLOCK}${NEW_PROMPT}`);

  await run.clock.advance(2000);

  expect(await submitting).toEqual({ drop: DROP_REASONS.COMPACTING });
  expect(statusOf(run)).toBe(CHECK_STATUSES.COMPACTING);

  await run.clock.advance(50);

  expect(run.chat.compactInstructions).toHaveLength(1);
  expect(enteredTexts(run)).toEqual([]);

  await run.clock.advance(COMPACT_MS);

  expect(enteredTexts(run)).toEqual([`${EDITOR_BLOCK}${NEW_PROMPT}`]);
  expect(run.box.entered[0]?.origin).toMatchObject({ asUser: true });
  expect(run.chat.compactInstructions?.[0]).toContain(COMPACT_INSTRUCTIONS[COMPACT_KINDS.BEFORE_PROMPT]);
  expect(run.chat.compactInstructions?.[0]).toContain(NEW_PROMPT);
  expect(run.chat.compactInstructions?.[0]).not.toContain("<ide_selection>");
  expect(statusOf(run)).toBe(CHECK_STATUSES.IDLE);
  expect(run.chat.kept.heldPrompts?.value).toEqual([]);
  expect(run.toasts).toEqual([]);
});

test("the compact's instructions hold only the first 2,000 characters of a long prompt", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, COMPACTING_MODEL);
  const longPrompt = "a".repeat(100000);

  await startSession($);
  await typeToEnd($, run, longPrompt);

  expect(run.chat.compactInstructions?.[0]).toContain("a".repeat(PROMPT_START_CHARACTERS));
  expect(run.chat.compactInstructions?.[0]).not.toContain("a".repeat(PROMPT_START_CHARACTERS + 1));
  expect(enteredTexts(run)).toEqual([longPrompt]);
});

test("a skipped compact still sends the prompt once, and says so in one toast", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, COMPACTING_MODEL);

  run.chat.isCompactSkipped = true;
  await startSession($);
  await typeToEnd($, run);

  expect(run.chat.compactInstructions).toHaveLength(1);
  expect(enteredTexts(run)).toEqual([NEW_PROMPT]);
  expect(run.toasts).toEqual(["Compact was skipped: made-up reason. Your prompt was sent as it is."]);
  expect(statusOf(run)).toBe(CHECK_STATUSES.IDLE);
});

test("mode ask holds the prompt and asks; \"Send as it is\" pressed twice sends it once with no compact", async (
  $,
  on,
) => {
  const run = setUp(on, AUTO_COMPACT_MODES.ASK, COMPACTING_MODEL);

  await startSession($);

  expect(await typeToEnd($, run)).toEqual({ drop: DROP_REASONS.ASKING });

  const band = await mountBand($, "terminal");

  expect(await band.find({ type: "Text", text: ASKING_TEXT })).toBeDefined();
  expect(await band.find({ type: "Button", key: COMPACT_THEN_SEND_LABEL })).toBeDefined();
  expect(await band.find({ type: "Button", key: SEND_AS_IS_LABEL })).toBeDefined();
  expect(enteredTexts(run)).toEqual([]);

  const first = band.press({ key: SEND_AS_IS_LABEL });
  const second = band.press({ key: SEND_AS_IS_LABEL });

  await Promise.all([first, second]);
  await band.unmount();

  expect(run.chat.compactInstructions).toBeUndefined();
  expect(enteredTexts(run)).toEqual([NEW_PROMPT]);
  expect(run.box.entered[0]?.origin).toMatchObject({ asUser: true });
  expect(statusOf(run)).toBe(CHECK_STATUSES.IDLE);
});

test("mode ask: \"Compact, then send\" pressed twice compacts once, then sends the prompt once", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.ASK, COMPACTING_MODEL);

  await startSession($);
  await typeToEnd($, run);

  const band = await mountBand($, "terminal");
  const first = band.press({ key: COMPACT_THEN_SEND_LABEL });
  const second = band.press({ key: COMPACT_THEN_SEND_LABEL });

  await run.clock.settle();

  expect(run.chat.compactInstructions).toHaveLength(1);
  expect(enteredTexts(run)).toEqual([]);

  await run.clock.advance(COMPACT_MS);
  await Promise.all([first, second]);
  await band.unmount();

  expect(run.chat.compactInstructions).toHaveLength(1);
  expect(enteredTexts(run)).toEqual([NEW_PROMPT]);
  expect(statusOf(run)).toBe(CHECK_STATUSES.IDLE);
});

test("a second prompt while the first is checked ends the check, and both enter in order", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, COMPACTING_MODEL);

  await startSession($);

  const first = typePrompt($);

  await run.clock.settle();

  expect(statusOf(run)).toBe(CHECK_STATUSES.CHECKING);

  run.box.slowText = NEW_PROMPT;

  const second = typePrompt($, SECOND_PROMPT);

  await run.clock.advance(ALL_DONE_MS);

  expect(await first).toMatchObject({ text: NEW_PROMPT });
  expect(await second).toMatchObject({ text: SECOND_PROMPT });
  expect(enteredTexts(run)).toEqual([NEW_PROMPT, SECOND_PROMPT]);
  expect(run.model.calls).toHaveLength(2);
  expect(run.chat.compactInstructions).toBeUndefined();
  expect(statusOf(run)).toBe(CHECK_STATUSES.IDLE);
});

test("a second typed prompt while the band asks is dropped, then both enter once in order with no compact", async (
  $,
  on,
) => {
  const run = setUp(on, AUTO_COMPACT_MODES.ASK, COMPACTING_MODEL);

  await startSession($);
  await typeToEnd($, run);

  expect(await typePrompt($, SECOND_PROMPT)).toEqual({ drop: DROP_REASONS.BEHIND_HELD });
  expect(enteredTexts(run)).toEqual([]);

  await run.clock.advance(ALL_DONE_MS);

  expect(enteredTexts(run)).toEqual([NEW_PROMPT, SECOND_PROMPT]);
  expect(run.box.entered[0]?.origin).toMatchObject({ asUser: true });
  expect(run.box.entered[1]?.origin).toMatchObject({ asUser: true });
  expect(run.chat.compactInstructions).toBeUndefined();
  expect(run.model.calls).toHaveLength(2);
  expect(statusOf(run)).toBe(CHECK_STATUSES.IDLE);
  expect(run.chat.kept.heldPrompts?.value).toEqual([]);

  const band = await mountBand($, "terminal");

  expect(await band.find({ type: "Text", text: ASKING_TEXT })).toBeUndefined();
  await band.unmount();
});

test("a slash command while the band asks enters at once, and the band still asks", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.ASK, COMPACTING_MODEL);

  await startSession($);
  await typeToEnd($, run);
  await typePrompt($, "/review", {
    command: {
      name: "review",
      args: "",
    },
  });
  await run.clock.advance(ALL_DONE_MS);

  const band = await mountBand($, "terminal");

  expect(enteredTexts(run)).toEqual(["/review"]);
  expect(run.chat.kept.heldPrompts?.value).toEqual([NEW_PROMPT]);
  expect(statusOf(run)).toBe(CHECK_STATUSES.ASKING);
  expect(await band.find({ type: "Text", text: ASKING_TEXT })).toBeDefined();
  await band.unmount();
});

test("while compacting, a typed prompt is held behind the first and a slash command enters at once", async (
  $,
  on,
) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, COMPACTING_MODEL);

  await startSession($);

  const first = typePrompt($);

  await run.clock.advance(2050);

  expect(await first).toEqual({ drop: DROP_REASONS.COMPACTING });
  expect(await typePrompt($, SECOND_PROMPT)).toEqual({ drop: DROP_REASONS.COMPACTING });

  await typePrompt($, "/review", {
    command: {
      name: "review",
      args: "",
    },
  });

  expect(enteredTexts(run)).toEqual(["/review"]);

  await run.clock.advance(COMPACT_MS);

  expect(enteredTexts(run)).toEqual(["/review", NEW_PROMPT, SECOND_PROMPT]);
  expect(run.chat.compactInstructions).toHaveLength(1);
  expect(run.model.calls).toHaveLength(2);
  expect(statusOf(run)).toBe(CHECK_STATUSES.IDLE);
});

test("a typed prompt with a turn id while compacting is held behind the first, and each enters once", async (
  $,
  on,
) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, COMPACTING_MODEL);

  await startSession($);

  const first = typePrompt($);

  await run.clock.advance(2050);

  expect(await first).toEqual({ drop: DROP_REASONS.COMPACTING });
  expect(await typePrompt($, SECOND_PROMPT, { turnId: "made-up-turn" })).toEqual({ drop: DROP_REASONS.COMPACTING });
  expect(enteredTexts(run)).toEqual([]);

  await run.clock.advance(ALL_DONE_MS);

  expect(enteredTexts(run)).toEqual([NEW_PROMPT, SECOND_PROMPT]);
  expect(run.chat.compactInstructions).toHaveLength(1);
  expect(statusOf(run)).toBe(CHECK_STATUSES.IDLE);
});

test("a typed prompt with a turn id while the band asks is held behind the first, and each enters once", async (
  $,
  on,
) => {
  const run = setUp(on, AUTO_COMPACT_MODES.ASK, COMPACTING_MODEL);

  await startSession($);
  await typeToEnd($, run);

  expect(await typePrompt($, SECOND_PROMPT, { turnId: "made-up-turn" })).toEqual({ drop: DROP_REASONS.BEHIND_HELD });
  expect(enteredTexts(run)).toEqual([]);

  await run.clock.advance(ALL_DONE_MS);

  expect(enteredTexts(run)).toEqual([NEW_PROMPT, SECOND_PROMPT]);
  expect(run.chat.compactInstructions).toBeUndefined();
  expect(statusOf(run)).toBe(CHECK_STATUSES.IDLE);
});

test("a prompt that is not from the box enters while the band asks, and the held prompt stays held", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.ASK, COMPACTING_MODEL);

  await startSession($);
  await typeToEnd($, run);
  await typePrompt($, "<task-notification>The build finished.</task-notification>", {
    origin: {
      kind: "task-notification",
    },
  });

  expect(enteredTexts(run)).toEqual(["<task-notification>The build finished.</task-notification>"]);
  expect(run.chat.kept.heldPrompts?.value).toEqual([NEW_PROMPT]);
  expect(statusOf(run)).toBe(CHECK_STATUSES.ASKING);
});

test("a chat that starts with a held prompt answers the start first, then sends the prompt once after 50 ms", async (
  $,
  on,
) => {
  const run = setUp(on, AUTO_COMPACT_MODES.ASK, COMPACTING_MODEL);

  run.chat.keptBefore.checkStatus = CHECK_STATUSES.ASKING;
  run.chat.keptBefore.heldPrompts = [NEW_PROMPT];
  await startSession($);

  expect(enteredTexts(run)).toEqual([]);

  await run.clock.advance(COMPACT_DEFER_MS - 1);

  expect(enteredTexts(run)).toEqual([]);

  await run.clock.advance(1);

  expect(enteredTexts(run)).toEqual([NEW_PROMPT]);
  expect(statusOf(run)).toBe(CHECK_STATUSES.IDLE);

  await run.clock.advance(TICK_MS);

  expect(run.chat.kept.now?.value).toBe(FAKE_SESSION.now + TICK_MS);
  expect(enteredTexts(run)).toEqual([NEW_PROMPT]);
});

test("a status left by a reload with nothing behind it is cleared, and the prompt is checked", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, modelOf(estimateOf(5), breakOf(0.9)));

  await startSession($);
  await typeToEnd($, run);
  run.chat.keptBefore.checkStatus = CHECK_STATUSES.CHECKING;
  await typeToEnd($, run, SECOND_PROMPT);

  expect(run.model.calls).toHaveLength(4);
  expect(enteredTexts(run)).toEqual([NEW_PROMPT, SECOND_PROMPT]);
});

test("a chat that starts again before the compact begins sends the held prompt once and compacts nothing", async (
  $,
  on,
) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, COMPACTING_MODEL);

  await startSession($);

  const first = typePrompt($);

  await run.clock.advance(2000);

  expect(await first).toEqual({ drop: DROP_REASONS.COMPACTING });

  await startSession($);
  await run.clock.advance(ALL_DONE_MS);

  expect(enteredTexts(run)).toEqual([NEW_PROMPT]);
  expect(run.chat.compactInstructions).toBeUndefined();
  expect(statusOf(run)).toBe(CHECK_STATUSES.IDLE);
});

test("a compact that throws still sends the held prompt once", async ($, on) => {
  on("state.set", { plugin: "compactwise", key: "carriedDollars" }, () => ({ deny: "made-up refusal" }));

  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, COMPACTING_MODEL);

  await startSession($);
  await typeToEnd($, run);

  expect(run.chat.compactInstructions).toHaveLength(1);
  expect(enteredTexts(run)).toEqual([NEW_PROMPT]);
  expect(statusOf(run)).toBe(CHECK_STATUSES.IDLE);
});

test("a status left by a reload is cleared also when the prompt is not checked", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, COMPACTING_MODEL);

  await startSession($);
  run.chat.keptBefore.checkStatus = CHECK_STATUSES.ASKING;
  await typePrompt($, "/review", {
    command: {
      name: "review",
      args: "",
    },
  });

  expect(enteredTexts(run)).toEqual(["/review"]);
  expect(statusOf(run)).toBe(CHECK_STATUSES.IDLE);
});

test("a background notice during the check enters at once and does not end the check", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, COMPACTING_MODEL);
  const notice = "<task-notification>The build finished.</task-notification>";

  await startSession($);

  const first = typePrompt($);

  await run.clock.settle();
  await typePrompt($, notice, {
    origin: {
      kind: "task-notification",
    },
  });

  expect(enteredTexts(run)).toEqual([notice]);

  await run.clock.advance(ALL_DONE_MS);

  expect(await first).toEqual({ drop: DROP_REASONS.COMPACTING });
  expect(enteredTexts(run)).toEqual([notice, NEW_PROMPT]);
  expect(run.chat.compactInstructions).toHaveLength(1);
});

test("the band reads the check while it runs, with no \"Compact now\" and no empty row of buttons", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, COMPACTING_MODEL, 0);

  await startSession($);

  const idle = await mountBand($, "terminal");

  expect(await idle.find({ type: "Button", key: COMPACT_NOW_LABEL })).toBeDefined();
  await idle.unmount();

  const submitting = typePrompt($);

  await run.clock.settle();

  const checking = await mountBand($, "terminal");
  const emptyBoxes = (await checking.findAll({ type: "Box" })).filter((box) => box.children.length === 0);

  expect(await checking.find({ type: "Text", text: CHECKING_TEXT })).toBeDefined();
  expect(await checking.find({ type: "Button", key: COMPACT_NOW_LABEL })).toBeUndefined();
  expect(emptyBoxes).toEqual([]);
  await checking.unmount();
  await run.clock.advance(2000);
  await submitting;

  const compacting = await mountBand($, "terminal");

  expect(await compacting.find({ type: "Button", key: COMPACT_NOW_LABEL })).toBeUndefined();
  await compacting.unmount();
  await run.clock.advance(ALL_DONE_MS);

  expect(enteredTexts(run)).toEqual([NEW_PROMPT]);
});

test("Stop in the editor puts the typed text back in the box, and the status is idle", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, {
    ...COMPACTING_MODEL,
    messagesRefusal: "remote-cancel",
  });

  await startSession($);
  await typeToEnd($, run, `${EDITOR_BLOCK}${NEW_PROMPT}`);

  expect(run.box.fills).toEqual([NEW_PROMPT]);
  expect(statusOf(run)).toBe(CHECK_STATUSES.IDLE);
  expect(enteredTexts(run)).toEqual([`${EDITOR_BLOCK}${NEW_PROMPT}`]);
});

test("Esc in the terminal fills nothing, and the status is idle", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, {
    ...COMPACTING_MODEL,
    messagesRefusal: "user-cancel",
  });

  await startSession($);
  await typeToEnd($, run);

  expect(run.box.fills).toEqual([]);
  expect(statusOf(run)).toBe(CHECK_STATUSES.IDLE);
  expect(enteredTexts(run)).toEqual([NEW_PROMPT]);
});

test("a refused read of the chat's messages lets the prompt enter once, and the status is idle", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, {
    ...COMPACTING_MODEL,
    messagesRefusal: "made-up refusal",
  });

  await startSession($);
  await typeToEnd($, run);

  expect(run.model.calls).toEqual([]);
  expect(enteredTexts(run)).toEqual([NEW_PROMPT]);
  expect(statusOf(run)).toBe(CHECK_STATUSES.IDLE);
});

test("an estimate of 5 with 8 left enters before the break check answers", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, modelOf(estimateOf(5, 800), breakOf(0.9, 2000)));

  await startSession($);

  const submitting = typePrompt($);

  await run.clock.advance(800);

  expect(await submitting).toMatchObject({ text: NEW_PROMPT });
  expect(enteredTexts(run)).toEqual([NEW_PROMPT]);
  expect(statusOf(run)).toBe(CHECK_STATUSES.IDLE);

  await run.clock.advance(ALL_DONE_MS);

  expect(enteredTexts(run)).toEqual([NEW_PROMPT]);
  expect(run.chat.compactInstructions).toBeUndefined();
});

test("an estimate one below the requests left enters at once", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, modelOf(estimateOf(7, 800), breakOf(0.9, 2000)));

  await startSession($);

  const submitting = typePrompt($);

  await run.clock.advance(800);

  expect(await submitting).toMatchObject({ text: NEW_PROMPT });
});

test("an estimate equal to the requests left waits for the break check", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, modelOf(estimateOf(8, 800), breakOf(0.9, 2000)));

  await startSession($);

  const submitting = typePrompt($);

  await run.clock.advance(800);

  expect(enteredTexts(run)).toEqual([]);

  await run.clock.advance(1200);

  expect(await submitting).toEqual({ drop: DROP_REASONS.COMPACTING });

  await run.clock.advance(ALL_DONE_MS);

  expect(enteredTexts(run)).toEqual([NEW_PROMPT]);
});

test("an estimate of 9 and a break at 0.8 compact", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, modelOf(estimateOf(9), breakOf(0.8)));

  await startSession($);

  expect(await typeToEnd($, run)).toEqual({ drop: DROP_REASONS.COMPACTING });
  expect(run.chat.compactInstructions).toHaveLength(1);
  expect(enteredTexts(run)).toEqual([NEW_PROMPT]);
});

test("an estimate of 9 and a break at 0.3 enter with no compact", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, modelOf(estimateOf(9), breakOf(0.3)));

  await startSession($);

  expect(await typeToEnd($, run)).toMatchObject({ text: NEW_PROMPT });
  expect(run.chat.compactInstructions).toBeUndefined();
  expect(enteredTexts(run)).toEqual([NEW_PROMPT]);
});

test("an api error on both calls lets the prompt enter", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, modelOf({
    result: apiError,
    afterMs: 300,
  }, {
    result: apiError,
    afterMs: 400,
  }));

  await startSession($);
  await typeToEnd($, run);

  expect(enteredTexts(run)).toEqual([NEW_PROMPT]);
  expect(run.chat.compactInstructions).toBeUndefined();
});

test("a model call that rejects on both lets the prompt enter", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, modelOf(rejected(300), rejected(400)));

  await startSession($);
  await typeToEnd($, run);

  expect(run.model.calls).toHaveLength(2);
  expect(enteredTexts(run)).toEqual([NEW_PROMPT]);
  expect(statusOf(run)).toBe(CHECK_STATUSES.IDLE);
});

test("a rejected estimate does not stop a break check that compacts", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, modelOf(rejected(300), breakOf(0.9)));

  await startSession($);

  expect(await typeToEnd($, run)).toEqual({ drop: DROP_REASONS.COMPACTING });
});

test("an estimate cut by its time limit and a break at 0.9 compact", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, modelOf({
    result: aborted,
    afterMs: 3000,
  }, breakOf(0.9, 3500)));

  await startSession($);

  expect(await typeToEnd($, run)).toEqual({ drop: DROP_REASONS.COMPACTING });
});

test("an estimate reply that cannot be read counts as no estimate", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, modelOf({
    result: answered("about five"),
    afterMs: 800,
  }, breakOf(0.9)));

  await startSession($);

  expect(await typeToEnd($, run)).toEqual({ drop: DROP_REASONS.COMPACTING });
});

test("with 0 requests left only the break check is sent", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, COMPACTING_MODEL, 0);

  await startSession($);

  expect(await typeToEnd($, run)).toEqual({ drop: DROP_REASONS.COMPACTING });
  expect(systemsOf(run)).toEqual([BREAK_INSTRUCTIONS]);
});

test("both calls start before either answers, each with its own time limit", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, modelOf(estimateOf(5), breakOf(0.9)));

  await startSession($);

  const submitting = typePrompt($);

  await run.clock.settle();

  expect(systemsOf(run).sort()).toEqual([BREAK_INSTRUCTIONS, ESTIMATE_INSTRUCTIONS].sort());
  expect(run.model.calls.find((call) => call.system === ESTIMATE_INSTRUCTIONS)?.timeoutMs).toBe(3000);
  expect(run.model.calls.find((call) => call.system === BREAK_INSTRUCTIONS)?.timeoutMs).toBe(6000);

  await run.clock.advance(ALL_DONE_MS);
  await submitting;
});

test("the break check reads the chat's first prompt and the new prompt", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, modelOf(estimateOf(9), breakOf(0.3)));

  await startSession($);
  await typeToEnd($, run);

  const breakCall = run.model.calls.find((call) => call.system === BREAK_INSTRUCTIONS);

  expect(breakCall?.prompt).toContain(FIRST_PROMPT);
  expect(breakCall?.prompt).toContain(NEW_PROMPT);
});

const PAID_MODEL = modelOf({
  result: answered("{\"requests\": 5}", ESTIMATE_USAGE),
  afterMs: 800,
}, {
  result: answered("{\"break\": true, \"confidence\": 0.9}", BREAK_USAGE),
  afterMs: 2000,
});

const slowCheck = (estimateWaitMs: number): CheckRecord => ({
  waitMs: estimateWaitMs,
  estimateWaitMs,
  estimate: 9,
  actualRequests: 9,
});

test("a covered estimate keeps its record at once, and the dollars of both calls once the break check answers", async (
  $,
  on,
) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, PAID_MODEL);

  await startSession($);

  const submitting = typePrompt($);

  await run.clock.advance(800);

  expect(await submitting).toMatchObject({ text: NEW_PROMPT });
  expect(keptTrackingOf(run.chat).checks).toEqual([
    {
      waitMs: 800,
      estimateWaitMs: 800,
      estimate: 5,
      actualRequests: null,
    },
  ]);
  expect(keptTrackingOf(run.chat).checkCount).toBe(1);
  expect(keptTrackingOf(run.chat).checkDollars).toBe(0);

  await run.clock.advance(ALL_DONE_MS);

  expectDollars(keptTrackingOf(run.chat).checkDollars, ESTIMATE_DOLLARS + BREAK_DOLLARS);
  expect(keptTrackingOf(run.chat).checkCount).toBe(1);
  expect(run.chat.kept.tracking?.hasLasts).toBe(true);
});

test("a check that compacts keeps the whole wait and the estimate's own wait", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, modelOf(estimateOf(9, 800), breakOf(0.9, 2000)));

  await startSession($);

  expect(await typeToEnd($, run)).toEqual({ drop: DROP_REASONS.COMPACTING });
  expect(keptTrackingOf(run.chat).checks).toEqual([
    {
      waitMs: 2000,
      estimateWaitMs: 800,
      estimate: 9,
      actualRequests: null,
    },
  ]);
  expect(run.chat.kept.tracking?.hasLasts).toBe(true);
});

test("with 0 requests left the record has no estimate and no wait of its own", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, COMPACTING_MODEL, 0);

  await startSession($);
  await typeToEnd($, run);

  expect(keptTrackingOf(run.chat).checks).toEqual([
    {
      waitMs: 2000,
      estimateWaitMs: null,
      estimate: null,
      actualRequests: null,
    },
  ]);
});

test("an estimate cut by its time limit is kept with its wait and no estimate", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, modelOf({
    result: aborted,
    afterMs: 3000,
  }, breakOf(0.9, 3500)));

  await startSession($);
  await typeToEnd($, run);

  expect(keptTrackingOf(run.chat).checks).toEqual([
    {
      waitMs: 3500,
      estimateWaitMs: 3000,
      estimate: null,
      actualRequests: null,
    },
  ]);
});

test("a call whose result names no model, or a model with no price, adds no dollars", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, modelOf({
    result: {
      isAnswered: true,
      text: "{\"requests\": 9}",
      usage: ESTIMATE_USAGE,
    },
    afterMs: 800,
  }, {
    result: {
      ...answered("{\"break\": false, \"confidence\": 0.9}", BREAK_USAGE),
      model: "made-up-model-1",
    },
    afterMs: 2000,
  }));

  await startSession($);
  await typeToEnd($, run);

  expect(keptTrackingOf(run.chat).checkCount).toBe(1);
  expect(keptTrackingOf(run.chat).checkDollars).toBe(0);
});

test("an api error on both calls keeps a record of 0 dollars", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, modelOf({
    result: apiError,
    afterMs: 300,
  }, {
    result: apiError,
    afterMs: 400,
  }));

  await startSession($);
  await typeToEnd($, run);

  expect(keptTrackingOf(run.chat).checks).toEqual([
    {
      waitMs: 400,
      estimateWaitMs: 300,
      estimate: null,
      actualRequests: null,
    },
  ]);
  expect(keptTrackingOf(run.chat).checkDollars).toBe(0);
});

test("a model call that rejects on both still keeps a record", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, modelOf(rejected(300), rejected(400)));

  await startSession($);
  await typeToEnd($, run);

  expect(keptTrackingOf(run.chat).checkCount).toBe(1);
  expect(keptTrackingOf(run.chat).checks[0]?.estimateWaitMs).toBe(300);
  expect(keptTrackingOf(run.chat).checkDollars).toBe(0);
});

test("a check ended by a second prompt still keeps its record and its dollars", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, modelOf({
    result: answered("{\"requests\": 9}", ESTIMATE_USAGE),
    afterMs: 800,
  }, {
    result: answered("{\"break\": true, \"confidence\": 0.9}", BREAK_USAGE),
    afterMs: 2000,
  }));

  await startSession($);

  const first = typePrompt($);

  await run.clock.settle();

  const second = typePrompt($, SECOND_PROMPT);

  await run.clock.advance(ALL_DONE_MS);
  await Promise.all([first, second]);

  expect(enteredTexts(run)).toEqual([NEW_PROMPT, SECOND_PROMPT]);
  expect(keptTrackingOf(run.chat).checkCount).toBe(1);
  expect(keptTrackingOf(run.chat).checks[0]?.estimate).toBe(9);
  expectDollars(keptTrackingOf(run.chat).checkDollars, ESTIMATE_DOLLARS + BREAK_DOLLARS);
});

test("a slow estimate history sends the break check only", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, COMPACTING_MODEL);

  run.chat.keptBefore.tracking = {
    checks: [3000, 3000, 3000, 3000, 3000].map(slowCheck),
    checkCount: 5,
    checkDollars: 0.1,
    compactionCount: 0,
    compactionDollars: 0,
    avoidedDollars: 0,
    savingFromTokens: null,
  };
  await startSession($);
  await typeToEnd($, run);

  expect(systemsOf(run)).toEqual([BREAK_INSTRUCTIONS]);
  expect(keptTrackingOf(run.chat).checkCount).toBe(6);
  expect(keptTrackingOf(run.chat).checks).toHaveLength(6);
});

test("five slow estimates followed by five checks without one send the estimate again", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, COMPACTING_MODEL);
  const withoutEstimate: CheckRecord = {
    waitMs: 500,
    estimateWaitMs: null,
    estimate: null,
    actualRequests: 9,
  };

  run.chat.keptBefore.tracking = {
    checks: [...[3000, 3000, 3000, 3000, 3000].map(slowCheck), ...Array(5).fill(withoutEstimate)],
    checkCount: 10,
    checkDollars: 0.1,
    compactionCount: 0,
    compactionDollars: 0,
    avoidedDollars: 0,
    savingFromTokens: null,
  };
  await startSession($);
  await typeToEnd($, run);

  expect(systemsOf(run).sort()).toEqual([BREAK_INSTRUCTIONS, ESTIMATE_INSTRUCTIONS].sort());
});

test("an estimate history just under the limit still sends the estimate", async ($, on) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, COMPACTING_MODEL);

  run.chat.keptBefore.tracking = {
    checks: [2999, 2999, 2999, 2999, 2999].map(slowCheck),
    checkCount: 5,
    checkDollars: 0.1,
    compactionCount: 0,
    compactionDollars: 0,
    avoidedDollars: 0,
    savingFromTokens: null,
  };
  await startSession($);
  await typeToEnd($, run);

  expect(systemsOf(run).sort()).toEqual([BREAK_INSTRUCTIONS, ESTIMATE_INSTRUCTIONS].sort());
});

test("a refused write of the check's dollars leaves the record and the entered prompt as they were", async ($, on) => {
  let trackingWrites = 0;

  on("state.set", { plugin: "compactwise", key: "tracking" }, (_, e, next) => {
    trackingWrites += 1;

    return trackingWrites === 1
      ? next(e)
      : { deny: "made-up refusal" };
  });

  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, PAID_MODEL);

  await startSession($);
  await typeToEnd($, run);

  expect(trackingWrites).toBe(2);
  expect(enteredTexts(run)).toEqual([NEW_PROMPT]);
  expect(keptTrackingOf(run.chat).checkCount).toBe(1);
  expect(keptTrackingOf(run.chat).checkDollars).toBe(0);
});

const COMPACT_STARTS_AT = FAKE_SESSION.now + 2000 + COMPACT_DEFER_MS;
const COMPACT_BEFORE_PROMPT_DOLLARS = 0.48;
const FIRST_WRITE_DOLLARS = 1.2;

const compactThenReturn = async ($: Engine, run: SubmitRun, promptCache: SessionPromptCache): Promise<void> => {
  run.chat.promptCache = promptCache;
  await startSession($);
  await typeToEnd($, run);
  run.chat.tokens = 100000;
  run.chat.writtenTokens = 75000;
  await sendPrompt($, "after", NEW_PROMPT);
};

test("a compact before a prompt on a warm cache that expires while it runs counts the read avoided only", async (
  $,
  on,
) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, COMPACTING_MODEL);

  await compactThenReturn($, run, {
    isWarm: true,
    expiresAt: COMPACT_STARTS_AT + COMPACT_MS / 2,
    ttl: CACHE_LIFETIMES.ONE_HOUR,
  });

  expect(run.chat.compactInstructions).toHaveLength(1);
  expect(keptTrackingOf(run.chat).savingCacheExpiresAt).toBeNull();
  expectDollars(keptTrackingOf(run.chat).avoidedDollars, 0.06);
  expectDollars(keptTrackingOf(run.chat).compactionDollars, COMPACT_BEFORE_PROMPT_DOLLARS + FIRST_WRITE_DOLLARS);
});

test("a compact before a prompt on a cache that expired before the prompt counts the rewrite it spared", async (
  $,
  on,
) => {
  const run = setUp(on, AUTO_COMPACT_MODES.AUTO, COMPACTING_MODEL);
  const expiredAt = FAKE_SESSION.now - 1;

  await compactThenReturn($, run, {
    isWarm: false,
    expiresAt: expiredAt,
    ttl: CACHE_LIFETIMES.ONE_HOUR,
  });

  expect(run.chat.compactInstructions).toHaveLength(1);
  expect(keptTrackingOf(run.chat).savingCacheExpiresAt).toBe(expiredAt);
  expectDollars(keptTrackingOf(run.chat).avoidedDollars, 6.4);
  expectDollars(keptTrackingOf(run.chat).compactionDollars, COMPACT_BEFORE_PROMPT_DOLLARS + FIRST_WRITE_DOLLARS);
});
