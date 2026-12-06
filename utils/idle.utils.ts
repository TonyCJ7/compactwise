import type { EngineInterface, Timer } from "claude-code";

import { ASSUMED_KEPT_BY_COMPACT_TOKENS } from "../constants/budget.constants";
import { CHECK_STATUSES } from "../constants/check.constants";
import { COMPACT_KINDS } from "../constants/compact.constants";
import { IDLE_LEAD_MS, IDLE_MIN_LEFT_MS } from "../constants/idle.constants";
import type { MayBeUndefined } from "../types/common.types";
import type { Snapshot } from "../types/snapshot.types";
import type { CacheReading, MayBeNull } from "../types/state.types";
import { compactForecastOf, summaryDollarsOf } from "./budget.utils";
import { lifetimeOf, timeLeftMs, toCacheReading } from "./cache.utils";
import { compactToastOf, runModCompact } from "./compact.utils";
import { writeDollars } from "./price.utils";
import { refreshSettings } from "./setting.utils";
import { readSnapshot } from "./snapshot.utils";

let idleTimer: MayBeUndefined<Timer>;

export const idleDelayMs = (cache: MayBeNull<CacheReading>, now: number): MayBeNull<number> => {
  const timeLeft = timeLeftMs(cache, now);

  if (timeLeft === null || timeLeft <= IDLE_LEAD_MS) {
    return null;
  }

  return timeLeft - IDLE_LEAD_MS;
};

export const usualCompactedSize = ({ recentCompactedSizes, fixedPartTokens }: Snapshot): MayBeNull<number> => {
  if (recentCompactedSizes.length > 0) {
    return recentCompactedSizes.reduce((sum, size) => sum + size, 0) / recentCompactedSizes.length;
  }

  if (fixedPartTokens === null) {
    return null;
  }

  return fixedPartTokens + ASSUMED_KEPT_BY_COMPACT_TOKENS;
};

const hasWarmCacheLeft = ({ cache, isCacheMeasured }: Snapshot, now: number): boolean => {
  const timeLeft = timeLeftMs(cache, now);

  return isCacheMeasured && cache?.isWarm === true && timeLeft !== null && timeLeft >= IDLE_MIN_LEFT_MS;
};

// The return finds the cache cold, so it writes the whole compacted chat once, not the share the budget assumes.
const isCompactCheaper = (snapshot: Snapshot): boolean => {
  const { context, model, cache } = snapshot;
  const forecast = compactForecastOf(context.tokens, model, snapshot);

  if (forecast === null) {
    return false;
  }

  const lifetime = lifetimeOf(cache);
  const withCompactDollars = summaryDollarsOf(context.tokens, forecast.price)
    + writeDollars(forecast.sizeAfterTokens, forecast.priceAfter, lifetime);
  const withoutCompactDollars = writeDollars(context.tokens, forecast.price, lifetime);

  return withCompactDollars < withoutCompactDollars;
};

export const shouldIdleCompact = (snapshot: Snapshot, now: number): boolean => {
  const { context, isTurnRunning, isAwaitingCompactedSize, isPrecomputedSinceRequest, isCompacting } = snapshot;
  const isPromptUnderWay = snapshot.checkStatus !== CHECK_STATUSES.IDLE;
  const usualSize = usualCompactedSize(snapshot);

  if (isTurnRunning || isAwaitingCompactedSize || isPrecomputedSinceRequest || isCompacting || isPromptUnderWay) {
    return false;
  }

  if (context.isEstimated || !hasWarmCacheLeft(snapshot, now)) {
    return false;
  }

  if (usualSize === null || context.tokens <= usualSize) {
    return false;
  }

  return isCompactCheaper(snapshot);
};

// The switch is shared by all chats, so it is read from the store; this chat's copy answers only a refused read.
async function compactIfIdle($: EngineInterface): Promise<void> {
  const settings = await refreshSettings($);

  if (!settings.isIdleCompactOn || !shouldIdleCompact(await readSnapshot($), await $.clock.now())) {
    return;
  }

  const toast = compactToastOf(await runModCompact($, COMPACT_KINDS.IDLE));

  if (toast !== null) {
    $.ui.toast(toast);
  }
}

// The engine's reading, not the state: after a swap a state read still shows the chat before it.
export async function armIdleTimer($: EngineInterface): Promise<void> {
  const { promptCache } = await $.session.usage();
  const delayMs = idleDelayMs(toCacheReading(promptCache), await $.clock.now());

  idleTimer?.cancel();
  idleTimer = delayMs === null
    ? undefined
    : $.clock.after(delayMs, () => compactIfIdle($));
}
