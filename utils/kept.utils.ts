import { RECENT_KEPT } from "../constants/budget.constants";
import { CACHE_LIFETIMES_NAMES } from "../constants/price.constants";
import { AUTO_COMPACT_MODES_NAMES, DEFAULT_SETTINGS } from "../constants/store.constants";
import type { MayBeUndefined, UnknownRecord } from "../types/common.types";
import type {
  AutoCompactMode,
  CacheLifetime,
  CacheReading,
  CompactedSizes,
  MayBeNull,
  ModSettings,
  PromptRecord,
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

const isCacheLifetime = (value: unknown): value is CacheLifetime => {
  return CACHE_LIFETIMES_NAMES.some((lifetime) => lifetime === value);
};

const isAutoCompactMode = (value: unknown): value is AutoCompactMode => {
  return AUTO_COMPACT_MODES_NAMES.some((mode) => mode === value);
};

const toPrompt = (kept: unknown): MayBeUndefined<PromptRecord> => {
  if (!isRecord(kept) || typeof kept.text !== "string") {
    return undefined;
  }

  if (!isRequestCount(kept.requests) || !isZeroOrMore(kept.dollars)) {
    return undefined;
  }

  return {
    text: kept.text,
    requests: kept.requests,
    dollars: kept.dollars,
  };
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
