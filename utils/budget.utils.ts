import type { SessionContextBreakdown } from "claude-code";

import {
  ASSUMED_KEPT_BY_COMPACT_TOKENS,
  ASSUMED_SUMMARY_OUTPUT_TOKENS,
  ASSUMED_WRITTEN_SHARE,
  FLOAT_ERROR_ALLOWANCE,
  FULL_PERCENT,
  LARGE_PROMPT_MIN_COUNTS,
  LARGE_PROMPT_SHARE,
  LARGE_PROMPT_START,
  MESSAGES_ROW,
  RECENT_KEPT,
  USED_KIND,
} from "../constants/budget.constants";
import { TOKENS_PER_MILLION } from "../constants/price.constants";
import { LEVELS } from "../constants/view.constants";
import type { Budget, CompactForecast } from "../types/budget.types";
import type { MayBeUndefined } from "../types/common.types";
import type { Snapshot } from "../types/snapshot.types";
import type { AutoCompactReading, ContextReading, MayBeNull, ModelPrice } from "../types/state.types";
import type { Level } from "../types/view.types";
import { lifetimeOf } from "./cache.utils";
import { percentOf } from "./format.utils";
import { findPrice, readDollars, writeDollars } from "./price.utils";

export const fixedPartOf = (breakdown: MayBeUndefined<SessionContextBreakdown>): MayBeNull<number> => {
  const usedRows = (breakdown?.categories ?? []).filter((row) => row.kind === USED_KIND);

  if (usedRows.length === 0 || usedRows.some((row) => row.id === undefined)) {
    return null;
  }

  return usedRows
    .filter((row) => row.id !== MESSAGES_ROW)
    .reduce((sum, row) => sum + row.tokens, 0);
};

export const toAutoCompactReading = (
  breakdown: MayBeUndefined<SessionContextBreakdown>,
): MayBeNull<AutoCompactReading> => {
  if (breakdown === undefined || !breakdown.isAutoCompactEnabled) {
    return null;
  }

  const threshold = breakdown.autoCompactThreshold;

  if (threshold === undefined || !Number.isFinite(threshold) || threshold <= 0) {
    return null;
  }

  return {
    atTokens: threshold,
    windowTokens: breakdown.rawMaxTokens,
  };
};

export const isNearlyFull = ({ tokens, window, autoCompact }: ContextReading): boolean => {
  return autoCompact === null && percentOf(tokens, window) >= FULL_PERCENT;
};

export const isNearAutoCompact = ({ tokens, autoCompact }: ContextReading): boolean => {
  return autoCompact !== null && percentOf(tokens, autoCompact.atTokens) >= FULL_PERCENT;
};

export const sizeAfterCompact = ({ compactedSizes, fixedPartTokens }: Snapshot): MayBeNull<number> => {
  if (compactedSizes !== null) {
    return compactedSizes.contextTokens;
  }

  if (fixedPartTokens === null) {
    return null;
  }

  return fixedPartTokens + ASSUMED_KEPT_BY_COMPACT_TOKENS;
};

export const compactForecastOf = (
  tokens: number,
  model: MayBeNull<string>,
  snapshot: Snapshot,
): MayBeNull<CompactForecast> => {
  const sizeAfterTokens = sizeAfterCompact(snapshot);

  if (sizeAfterTokens === null) {
    return null;
  }

  const { prices } = snapshot.options.extraPrices;
  const price = findPrice(model, tokens, prices);
  const priceAfter = findPrice(model, sizeAfterTokens, prices);

  if (price === undefined || priceAfter === undefined) {
    return null;
  }

  return {
    sizeAfterTokens,
    price,
    priceAfter,
  };
};

const extraDollarsOf = (tokens: number, { sizeAfterTokens, price, priceAfter }: CompactForecast): number => {
  return Math.max(0, readDollars(tokens, price) - readDollars(sizeAfterTokens, priceAfter));
};

export const summaryDollarsOf = (tokens: number, price: ModelPrice): number => {
  return readDollars(tokens, price) + (ASSUMED_SUMMARY_OUTPUT_TOKENS * price.output) / TOKENS_PER_MILLION;
};

const compactDollarsOf = (snapshot: Snapshot, { sizeAfterTokens, price, priceAfter }: CompactForecast): number => {
  const writtenTokens = snapshot.compactedSizes?.writtenTokens ?? sizeAfterTokens * ASSUMED_WRITTEN_SHARE;

  return summaryDollarsOf(snapshot.context.tokens, price)
    + writeDollars(writtenTokens, priceAfter, lifetimeOf(snapshot.cache));
};

export const extraDollarsAt = (tokens: number, model: MayBeNull<string>, snapshot: Snapshot): number => {
  const forecast = compactForecastOf(tokens, model, snapshot);

  if (forecast === null) {
    return 0;
  }

  return extraDollarsOf(tokens, forecast);
};

export const compactCostDollars = (snapshot: Snapshot): MayBeNull<number> => {
  const forecast = compactForecastOf(snapshot.context.tokens, snapshot.model, snapshot);

  if (forecast === null) {
    return null;
  }

  return compactDollarsOf(snapshot, forecast);
};

export const readBudget = (snapshot: Snapshot): MayBeNull<Budget> => {
  const { context, carriedDollars } = snapshot;
  const forecast = compactForecastOf(context.tokens, snapshot.model, snapshot);

  if (forecast === null) {
    return null;
  }

  const extraPerRequestDollars = extraDollarsOf(context.tokens, forecast);
  const compactCost = compactDollarsOf(snapshot, forecast);
  const budgetDollars = compactCost - carriedDollars;
  const hasExtra = extraPerRequestDollars > 0;

  return {
    sizeAfterTokens: forecast.sizeAfterTokens,
    perRequestDollars: readDollars(context.tokens, forecast.price),
    perRequestAfterDollars: readDollars(forecast.sizeAfterTokens, forecast.priceAfter),
    extraPerRequestDollars,
    carriedDollars,
    compactCostDollars: compactCost,
    budgetDollars,
    requestsLeft: hasExtra
      ? Math.max(0, Math.floor(budgetDollars / extraPerRequestDollars + FLOAT_ERROR_ALLOWANCE))
      : null,
    overspendDollars: hasExtra
      ? Math.max(0, carriedDollars - compactCost)
      : 0,
  };
};

export const largePromptSize = (counts: number[]): number => {
  const recent = counts.slice(-RECENT_KEPT);

  if (recent.length < LARGE_PROMPT_MIN_COUNTS) {
    return LARGE_PROMPT_START;
  }

  const rising = recent.sort((first, second) => first - second);

  return rising[Math.ceil(LARGE_PROMPT_SHARE * rising.length) - 1] ?? LARGE_PROMPT_START;
};

export const levelFor = (budget: MayBeNull<Budget>, context: ContextReading, largeSize: number): Level => {
  const requestsLeft = budget?.requestsLeft ?? null;

  if (isNearlyFull(context) || requestsLeft === 0) {
    return LEVELS.PAST;
  }

  if (requestsLeft !== null && requestsLeft <= largeSize) {
    return LEVELS.NEAR;
  }

  return LEVELS.CALM;
};
