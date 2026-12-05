import { atom, read, update } from "claude-code";
import type { EngineInterface } from "claude-code";

import type { ChatState } from "../types/snapshot.types";
import type { CacheReading, ContextReading, MayBeNull } from "../types/state.types";
import { toKeptCache } from "../utils/kept.utils";

const context = atom({ plugin: "compactwise", key: "context" } as const, {
  tokens: 0,
  window: 0,
  isEstimated: false,
  autoCompact: null,
});
const model = atom({ plugin: "compactwise", key: "model" } as const, null);
const fixedPartTokens = atom({ plugin: "compactwise", key: "fixedPartTokens" } as const, null);
const cache = atom({ plugin: "compactwise", key: "cache" } as const, null);
const isCacheMeasured = atom({ plugin: "compactwise", key: "isCacheMeasured" } as const, false);
const now = atom({ plugin: "compactwise", key: "now" } as const, 0);
const isTurnRunning = atom({ plugin: "compactwise", key: "isTurnRunning" } as const, false);

export async function readChatState($: EngineInterface): Promise<ChatState> {
  return {
    context: await read($, context),
    model: await read($, model),
    fixedPartTokens: await read($, fixedPartTokens),
    cache: toKeptCache(await read($, cache)),
    isCacheMeasured: await read($, isCacheMeasured),
    now: await read($, now),
    isTurnRunning: await read($, isTurnRunning),
  };
}

export async function updateContext($: EngineInterface, change: Partial<ContextReading>): Promise<void> {
  await update($, context, (reading) => ({ ...reading, ...change }));
}

export async function setModel($: EngineInterface, value: MayBeNull<string>): Promise<void> {
  await update($, model, () => value);
}

export async function setFixedPartTokens($: EngineInterface, tokens: MayBeNull<number>): Promise<void> {
  await update($, fixedPartTokens, () => tokens);
}

export async function setCache($: EngineInterface, reading: MayBeNull<CacheReading>): Promise<void> {
  await update($, cache, () => reading, { lasts: "transcript" });
}

export async function setCacheMeasured($: EngineInterface, isMeasured: boolean): Promise<void> {
  await update($, isCacheMeasured, () => isMeasured);
}

export async function setNow($: EngineInterface, time: number): Promise<void> {
  await update($, now, () => time);
}

export async function setTurnRunning($: EngineInterface, isRunning: boolean): Promise<void> {
  await update($, isTurnRunning, () => isRunning);
}
