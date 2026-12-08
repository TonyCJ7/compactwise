import type {
  On,
  RenderSurface,
  SessionContextBreakdown,
  SessionContextUsage,
  SessionMessage,
} from "claude-code";
import { mock } from "claude-code/testing";
import type { Engine } from "claude-code/testing";

import type { FakeChat } from "../types/chat.test.types";
import type { PromptRecord, Tracking } from "../types/state.types";
import { toPrompts, toTracking } from "./kept.utils";

export const FAKE_SESSION = {
  now: 1000,
  window: 1000000,
} as const;

const ANY_KEY = /./;

export const SUMMARY: SessionMessage[] = [{ role: "user", text: "A made-up summary of the chat.", toolUses: [] }];

const quickBreakdownOf = (chat: FakeChat, totalTokens: number): SessionContextBreakdown => ({
  categories: [],
  totalTokens,
  maxTokens: FAKE_SESSION.window,
  rawMaxTokens: FAKE_SESSION.window,
  autocompactSource: "model-default",
  percentage: 0,
  gridRows: [],
  model: "claude-fable-5-2",
  memoryFiles: [],
  mcpTools: [],
  agents: [],
  autoCompactThreshold: chat.autoCompactAt,
  isAutoCompactEnabled: chat.autoCompactAt !== undefined,
  apiUsage: null,
});

const contextOf = (chat: FakeChat): SessionContextUsage => {
  if (chat.estimatedTokens !== undefined) {
    return {
      window: FAKE_SESSION.window,
      breakdown: quickBreakdownOf(chat, chat.estimatedTokens),
    };
  }

  if (chat.autoCompactAt !== undefined) {
    return {
      window: FAKE_SESSION.window,
      tokens: chat.tokens,
      breakdown: quickBreakdownOf(chat, chat.tokens),
    };
  }

  return {
    window: FAKE_SESSION.window,
    tokens: chat.tokens,
  };
};

// Each hook reads the chat object when it answers, so a test changes the size between prompts.
export const fakeChat = (on: On, chat: FakeChat): void => {
  on("session.start", (_, e) => ({ cwd: e.cwd }));
  on("session.model", () => ({ value: chat.model }));
  on("session.usage", () => {
    chat.usageReads = (chat.usageReads ?? 0) + 1;

    return {
      value: {
        startedAt: 0,
        context: contextOf(chat),
        rateLimits: [],
        promptCache: chat.promptCache,
      },
    };
  });

  // Without this hook the kit rejects a compact with its own "no implementation for session.compact".
  if (chat.isCompactMissing !== true) {
    on("session.compact", async (_, e) => {
      chat.compactInstructions = [...(chat.compactInstructions ?? []), e.instructions ?? ""];

      if (chat.compactMs !== undefined) {
        await chat.clock?.sleep(chat.compactMs);
      }

      if (chat.isCompactSkipped === true) {
        return { skip: "made-up reason" };
      }

      return {
        messages: SUMMARY,
        tokensBefore: chat.compactTokensBefore,
        tokensAfter: chat.compactTokensAfter,
        usage: chat.compactUsage,
      };
    });
  }

  if (chat.clock === undefined) {
    on("clock.now", () => ({ value: chat.now ?? FAKE_SESSION.now }));
    on("clock.after", () => ({ deny: "no timers in this test" }));
    on("clock.every", () => ({ deny: "no timers in this test" }));
  }

  // The test's `$` has no store, so this keeps each write in `chat.store`.
  // Without a matcher, the kit refuses it as a second store.set hook beside mock.store.
  on("store.set", { key: ANY_KEY }, async (_, e, next) => {
    const result = await next(e);

    chat.store = {
      ...chat.store,
      [e.key]: e.value,
    };

    return result;
  });
  mock.store(on, chat.store);

  on("state.get", { plugin: "compactwise" }, async (_, e, next) => {
    const stored = await next(e);

    if (stored.deny !== undefined || !Object.hasOwn(chat.keptBefore, e.key)) {
      return stored;
    }

    return {
      value: {
        ...stored.value,
        value: chat.keptBefore[e.key],
      },
    };
  });
  on("state.set", { plugin: "compactwise" }, (_, e, next) => {
    delete chat.keptBefore[e.key];
    chat.kept[e.key] = {
      value: e.value,
      hasLasts: e.lasts === "transcript",
    };

    return next(e);
  });
  on("turn.start", (_, e) => ({ turnId: e.turnId }));
  on("turn.complete", () => ({ text: "" }));
  on("turn.step", async function* (_, e) {
    const writtenTokens = chat.writtenTokens ?? 0;

    return {
      turnId: e.turnId,
      index: e.index,
      answer: "",
      toolUses: [],
      stopReason: "end_turn",
      usage: {
        model: chat.model,
        input_tokens: 0,
        output_tokens: 0,
        cache_read_input_tokens: chat.tokens - writtenTokens,
        cache_creation_input_tokens: writtenTokens,
      },
    };
  });
};

export const sendRequest = async ($: Engine, turnId: string, index: number, agentId?: string): Promise<void> => {
  const stream = $.turn.step({
    turnId,
    index,
    model: "claude-fable-5-2",
    messageCount: 1,
    agentId,
  });

  for await (const chunk of stream) {
    void chunk;
  }

  await stream.result;
};

export const sendPrompt = async ($: Engine, turnId: string, text = "go", requests = 1): Promise<void> => {
  await $.turn.start({ turnId, text });

  for (let index = 0; index < requests; index += 1) {
    await sendRequest($, turnId, index);
  }

  await $.turn.complete({ turnId, answer: "", durationMs: 1, isAborted: false, reason: "answer" });
};

export const recordToasts = (on: On): string[] => {
  const toasts: string[] = [];

  on("ui.toast", (_, e) => {
    toasts.push(e.text);

    return { value: undefined };
  });

  return toasts;
};

export const recordLogs = (on: On): string[] => {
  const logs: string[] = [];

  on("ui.log", (_, e) => {
    logs.push(e.text);

    return { value: undefined };
  });

  return logs;
};

export const startSession = async ($: Engine, surface: RenderSurface = "terminal"): Promise<void> => {
  await $.session.start({ cwd: "/", surface, isInteractive: true });
};

export const keptPromptsOf = (chat: FakeChat): PromptRecord[] => {
  return toPrompts(chat.kept.promptLog?.value);
};

export const keptTrackingOf = (chat: FakeChat): Tracking => {
  return toTracking(chat.kept.tracking?.value);
};
