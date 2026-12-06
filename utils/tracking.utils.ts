import {
  CHECKS_KEPT,
  ESTIMATE_LIMIT_MS,
  SLOW_ESTIMATE_MIN_CHECKS,
  SLOW_ESTIMATE_RETRY_AFTER,
} from "../constants/check.constants";
import { COMPACT_KINDS } from "../constants/compact.constants";
import type { CompactKind } from "../types/compact.types";
import type { CacheReading, CheckRecord, MayBeNull, Tracking } from "../types/state.types";

const medianOf = (values: number[]): MayBeNull<number> => {
  const rising = [...values].sort((first, second) => first - second);
  const middle = Math.floor(rising.length / 2);
  const upper = rising[middle];
  const lower = rising[middle - 1];

  if (upper === undefined) {
    return null;
  }

  if (rising.length % 2 === 1 || lower === undefined) {
    return upper;
  }

  return (lower + upper) / 2;
};

export const addCheck = (tracking: Tracking, record: CheckRecord): Tracking => {
  return {
    ...tracking,
    checks: [...tracking.checks, record].slice(-CHECKS_KEPT),
    checkCount: tracking.checkCount + 1,
  };
};

export const addCheckDollars = (tracking: Tracking, dollars: number): Tracking => {
  return {
    ...tracking,
    checkDollars: tracking.checkDollars + dollars,
  };
};

export const hasOpenCheck = ({ checks }: Tracking): boolean => {
  return checks.some((check) => check.actualRequests === null);
};

export const setActualRequests = (tracking: Tracking, requests: number): Tracking => {
  const openAt = tracking.checks.findLastIndex((check) => check.actualRequests === null);

  return {
    ...tracking,
    checks: tracking.checks.map((check, index) => {
      return index === openAt
        ? {
          ...check,
          actualRequests: requests,
        }
        : check;
    }),
  };
};

export const addCompaction = (
  tracking: Tracking,
  dollars: number,
  tokensBefore: number,
  cacheExpiresAt: MayBeNull<number>,
): Tracking => {
  return {
    ...tracking,
    compactionCount: tracking.compactionCount + 1,
    compactionDollars: tracking.compactionDollars + dollars,
    savingFromTokens: tokensBefore,
    savingCacheExpiresAt: cacheExpiresAt,
  };
};

export const addCompactionDollars = (tracking: Tracking, dollars: number): Tracking => {
  return {
    ...tracking,
    compactionDollars: tracking.compactionDollars + dollars,
  };
};

export const addAvoided = (tracking: Tracking, dollars: number): Tracking => {
  return {
    ...tracking,
    avoidedDollars: tracking.avoidedDollars + dollars,
  };
};

export const stopSaving = (tracking: Tracking): Tracking => {
  return {
    ...tracking,
    savingFromTokens: null,
    savingCacheExpiresAt: null,
  };
};

export const isReturnCold = ({ savingCacheExpiresAt }: Tracking, now: number): boolean => {
  return savingCacheExpiresAt !== null && now >= savingCacheExpiresAt;
};

export const savingExpiryOf = (kind: CompactKind, cache: MayBeNull<CacheReading>, now: number): MayBeNull<number> => {
  const expiresAt = cache?.expiresAt ?? null;
  // Without the compact the prompt would have been sent at `now`, on a cache still warm, so no rewrite was spared.
  const isWarmBeforePrompt = kind === COMPACT_KINDS.BEFORE_PROMPT && expiresAt !== null && expiresAt > now;

  return isWarmBeforePrompt
    ? null
    : expiresAt;
};

export const typicalWaitMs = (checks: CheckRecord[]): MayBeNull<number> => {
  return medianOf(checks.map((check) => check.waitMs));
};

export const isEstimateSlow = (checks: CheckRecord[]): boolean => {
  const newestMeasuredAt = checks.findLastIndex((check) => check.estimateWaitMs !== null);
  const newestWaits = checks
    .map((check) => check.estimateWaitMs)
    .filter((waitMs) => waitMs !== null)
    .slice(-SLOW_ESTIMATE_MIN_CHECKS);
  const typical = medianOf(newestWaits);
  const newest = newestWaits.at(-1);

  if (newestWaits.length < SLOW_ESTIMATE_MIN_CHECKS || typical === null || newest === undefined) {
    return false;
  }

  const checksSince = checks.length - 1 - newestMeasuredAt;

  return typical >= ESTIMATE_LIMIT_MS && newest >= ESTIMATE_LIMIT_MS && checksSince < SLOW_ESTIMATE_RETRY_AFTER;
};

export const estimateError = (checks: CheckRecord[]): MayBeNull<number> => {
  const errors = checks.flatMap(({ estimate, actualRequests }) => {
    return estimate === null || actualRequests === null
      ? []
      : [Math.abs(estimate - actualRequests)];
  });

  if (errors.length === 0) {
    return null;
  }

  return Math.round(errors.reduce((sum, error) => sum + error, 0) / errors.length);
};

export const netSavedDollars = ({ avoidedDollars, compactionDollars, checkDollars }: Tracking): number => {
  return avoidedDollars - compactionDollars - checkDollars;
};
