import { RECENT_KEPT } from "../constants/budget.constants";
import { CHECKS_KEPT, EMPTY_TRACKING } from "../constants/check.constants";
import { CACHE_LIFETIMES_NAMES } from "../constants/price.constants";
import { EMPTY_TURN } from "../constants/prompt.constants";
import { AUTO_COMPACT_MODES_NAMES, DEFAULT_SETTINGS } from "../constants/store.constants";
import type { MayBeUndefined, UnknownRecord } from "../types/common.types";
import type {
  AutoCompactMode,
  CacheLifetime,
  CacheReading,
  CheckRecord,
  CompactedSizes,
  CostParts,
  MayBeNull,
  ModSettings,
  PromptRecord,
  Tracking,
} from "../types/state.types";

export const isRecord = (value: unknown): value is UnknownRecord => {
  return typeof value === "object" && value !== null && !Array.isArray(value);
};

export const isRequestCount = (value: unknown): value is number => {
  return typeof value === "number" && Number.isInteger(value) && value >= 1;
};

const isZeroOrMore = (value: unknown): value is number => {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
};

const isWholeCount = (value: unknown): value is number => {
  return isZeroOrMore(value) && Number.isInteger(value);
};

const isNullOrZeroOrMore = (value: unknown): value is MayBeNull<number> => {
  return value === null || isZeroOrMore(value);
};

const isNullOrRequestCount = (value: unknown): value is MayBeNull<number> => {
  return value === null || isRequestCount(value);
};

const isCacheLifetime = (value: unknown): value is CacheLifetime => {
  return CACHE_LIFETIMES_NAMES.some((lifetime) => lifetime === value);
};

const isAutoCompactMode = (value: unknown): value is AutoCompactMode => {
  return AUTO_COMPACT_MODES_NAMES.some((mode) => mode === value);
};

const toParts = (kept: unknown): MayBeNull<CostParts> => {
  if (!isRecord(kept) || !isZeroOrMore(kept.cacheRead) || !isZeroOrMore(kept.cacheWrite)) {
    return null;
  }

  if (!isZeroOrMore(kept.output) || !isZeroOrMore(kept.input)) {
    return null;
  }

  return {
    cacheRead: kept.cacheRead,
    cacheWrite: kept.cacheWrite,
    output: kept.output,
    input: kept.input,
  };
};

export const toTurn = (kept: unknown): PromptRecord => {
  if (!isRecord(kept) || typeof kept.text !== "string") {
    return EMPTY_TURN;
  }

  if (!isWholeCount(kept.requests) || !isZeroOrMore(kept.dollars)) {
    return EMPTY_TURN;
  }

  return {
    text: kept.text,
    requests: kept.requests,
    dollars: kept.dollars,
    parts: toParts(kept.parts),
  };
};

const toPrompt = (kept: unknown): MayBeUndefined<PromptRecord> => {
  const turn = toTurn(kept);

  return isRequestCount(turn.requests)
    ? turn
    : undefined;
};

export const toPrompts = (kept: unknown): PromptRecord[] => {
  if (!Array.isArray(kept)) {
    return [];
  }

  return kept
    .map(toPrompt)
    .filter((prompt): prompt is PromptRecord => prompt !== undefined);
};

export const toCompactedSizes = (kept: unknown): MayBeNull<CompactedSizes> => {
  if (!isRecord(kept) || !isZeroOrMore(kept.contextTokens) || !isZeroOrMore(kept.writtenTokens)) {
    return null;
  }

  return {
    contextTokens: kept.contextTokens,
    writtenTokens: kept.writtenTokens,
  };
};

export const toKeptDollars = (kept: unknown): number => {
  return isZeroOrMore(kept)
    ? kept
    : 0;
};

export const toKeptCache = (kept: unknown): MayBeNull<CacheReading> => {
  if (!isRecord(kept) || !isCacheLifetime(kept.lifetime) || typeof kept.isWarm !== "boolean") {
    return null;
  }

  if (kept.expiresAt !== null && !isZeroOrMore(kept.expiresAt)) {
    return null;
  }

  return {
    lifetime: kept.lifetime,
    expiresAt: kept.expiresAt,
    isWarm: kept.isWarm,
  };
};

export const toRecentList = (stored: unknown): number[] => {
  if (!Array.isArray(stored)) {
    return [];
  }

  return stored
    .filter(isZeroOrMore)
    .slice(-RECENT_KEPT);
};

export const toSettings = (stored: unknown): ModSettings => {
  if (!isRecord(stored)) {
    return DEFAULT_SETTINGS;
  }

  return {
    mode: isAutoCompactMode(stored.mode)
      ? stored.mode
      : null,
    isIdleCompactOn: stored.isIdleCompactOn === true,
  };
};

const toCheck = (kept: unknown): MayBeUndefined<CheckRecord> => {
  if (!isRecord(kept) || !isZeroOrMore(kept.waitMs)) {
    return undefined;
  }

  const { estimateWaitMs, estimate, actualRequests } = kept;

  if (!isNullOrZeroOrMore(estimateWaitMs) || !isNullOrRequestCount(estimate) || !isNullOrRequestCount(actualRequests)) {
    return undefined;
  }

  return {
    waitMs: kept.waitMs,
    estimateWaitMs,
    estimate,
    actualRequests,
  };
};

const toChecks = (kept: unknown): CheckRecord[] => {
  if (!Array.isArray(kept)) {
    return [];
  }

  return kept
    .map(toCheck)
    .filter((check): check is CheckRecord => check !== undefined)
    .slice(-CHECKS_KEPT);
};

export const toTracking = (kept: unknown): Tracking => {
  if (!isRecord(kept) || !isWholeCount(kept.checkCount) || !isWholeCount(kept.compactionCount)) {
    return EMPTY_TRACKING;
  }

  const { checkDollars, compactionDollars, avoidedDollars, savingFromTokens } = kept;

  if (!isZeroOrMore(checkDollars) || !isZeroOrMore(compactionDollars) || !isZeroOrMore(avoidedDollars)) {
    return EMPTY_TRACKING;
  }

  if (!isNullOrZeroOrMore(savingFromTokens)) {
    return EMPTY_TRACKING;
  }

  return {
    checks: toChecks(kept.checks),
    checkCount: kept.checkCount,
    checkDollars,
    compactionCount: kept.compactionCount,
    compactionDollars,
    avoidedDollars,
    savingFromTokens,
    savingCacheExpiresAt: isZeroOrMore(kept.savingCacheExpiresAt)
      ? kept.savingCacheExpiresAt
      : null,
  };
};
