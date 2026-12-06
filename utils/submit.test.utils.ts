import { mock } from "claude-code/testing";
import type { Engine } from "claude-code/testing";
import type { ModelCompleteResult, ModelUsage, On, PromptSubmitInput, PromptSubmitResult } from "claude-code";

import { ESTIMATE_INSTRUCTIONS } from "../constants/check.constants";
import { CACHE_LIFETIMES } from "../constants/price.constants";
import { RECENT_REQUEST_COUNTS_KEY, SETTINGS_KEY } from "../constants/store.constants";
import type { FakeChat } from "../types/chat.test.types";
import type { AutoCompactMode, MayBeNull } from "../types/state.types";
import type { FakeCall, FakeModel, SubmitRun } from "../types/submit.test.types";
import { FAKE_SESSION, fakeChat, recordToasts } from "./chat.test.utils";

export const FIRST_PROMPT = "Add a parser for the price option";
export const NEW_PROMPT = "Write the changelog for the release";
export const ALL_DONE_MS = 10000;
export const COMPACT_MS = 1000;
const COMPACT_COST_DOLLARS = 1.68;
const EXTRA_PER_REQUEST_DOLLARS = 0.06;
const SLOW_ENTRY_MS = 500;

export const NO_USAGE: ModelUsage = {
  input_tokens: 0,
  output_tokens: 0,
  cache_read_input_tokens: 0,
  cache_creation_input_tokens: 0,
};

export const answered = (text: string, usage = NO_USAGE): ModelCompleteResult => ({
  isAnswered: true,
  text,
  usage,
  model: "claude-fable-5-2",
});

export const estimateOf = (requests: number, afterMs = 800): FakeCall => ({
  result: answered(`{"requests": ${requests}}`),
  afterMs,
});

export const breakOf = (confidence: number, afterMs = 2000): FakeCall => ({
  result: answered(`{"break": true, "confidence": ${confidence}}`),
  afterMs,
});

export const modelOf = (estimate: FakeCall, breakCheck: FakeCall): FakeModel => ({
  estimate,
  breakCheck,
  messages: [
    {
      role: "user",
      text: FIRST_PROMPT,
      toolUses: [],
    },
    {
      role: "assistant",
      text: "The parser reads each entry and skips the ones it cannot read.",
      toolUses: [],
    },
  ],
  calls: [],
});

export const COMPACTING_MODEL = modelOf(estimateOf(9), breakOf(0.9));

export const carriedFor = (requestsLeft: number): number => {
  return COMPACT_COST_DOLLARS - requestsLeft * EXTRA_PER_REQUEST_DOLLARS;
};

const fakeModel = (on: On, run: SubmitRun): void => {
  const { model, clock } = run;

  on("session.messages", () => {
    return model.messagesRefusal === undefined
      ? { value: model.messages }
      : { deny: model.messagesRefusal };
  });
  on("model.complete", async (_, e) => {
    const call = e.system === ESTIMATE_INSTRUCTIONS
      ? model.estimate
      : model.breakCheck;

    model.calls.push(e);
    await clock.sleep(call.afterMs);

    if (call.result === null) {
      throw new Error("made-up refusal");
    }

    return { value: call.result };
  });
};

const recordBox = (on: On, { box, clock }: SubmitRun): void => {
  on("prompt.submit", async (_, e) => {
    if (e.text === box.slowText) {
      await clock.sleep(SLOW_ENTRY_MS);
    }

    box.entered.push(e);

    return { text: e.text };
  });
  on("prompt.fill", (_, e) => {
    box.fills.push(e.text);

    return { isFilled: true };
  });
};

export const setUp = (on: On, mode: MayBeNull<AutoCompactMode>, model: FakeModel, requestsLeft = 8): SubmitRun => {
  const clock = mock.clock(on, { now: FAKE_SESSION.now });
  const settings = mode === null
    ? {}
    : {
      [SETTINGS_KEY]: {
        mode,
        isIdleCompactOn: false,
      },
    };
  const chat: FakeChat = {
    model: "claude-fable-5-2",
    tokens: 400000,
    promptCache: {
      isWarm: true,
      ttl: CACHE_LIFETIMES.ONE_HOUR,
    },
    compactMs: COMPACT_MS,
    clock,
    store: {
      [RECENT_REQUEST_COUNTS_KEY]: [18, 18, 18, 18, 18],
      ...settings,
    },
    keptBefore: {
      compactedSizes: {
        contextTokens: 100000,
        writtenTokens: 75000,
      },
      carriedDollars: carriedFor(requestsLeft),
    },
    kept: {},
  };
  const run: SubmitRun = {
    chat,
    clock,
    model: {
      ...model,
      calls: [],
    },
    box: {
      entered: [],
      fills: [],
    },
    toasts: recordToasts(on),
  };

  fakeChat(on, chat);
  fakeModel(on, run);
  recordBox(on, run);

  return run;
};

export const typePrompt = ($: Engine, text = NEW_PROMPT, change: Partial<PromptSubmitInput> = {}) => {
  return $.prompt.submit({
    text,
    wait: false,
    origin: {
      kind: "composer",
    },
    ...change,
  });
};

export const typeToEnd = async ($: Engine, run: SubmitRun, text = NEW_PROMPT): Promise<PromptSubmitResult> => {
  const submitting = typePrompt($, text);

  await run.clock.advance(ALL_DONE_MS);

  return submitting;
};

export const enteredTexts = ({ box }: SubmitRun): string[] => {
  return box.entered.map((prompt) => prompt.text);
};
