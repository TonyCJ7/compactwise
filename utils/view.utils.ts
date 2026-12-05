import type { RenderSurface } from "claude-code";

import { ESTIMATE_MARK, LEVEL_COLORS, LEVELS, SURFACES, TERMINAL_LEVEL_COLORS } from "../constants/view.constants";
import type { MayBeUndefined } from "../types/common.types";
import type { Snapshot } from "../types/snapshot.types";
import type { CacheReading, ContextReading, MayBeNull, ModelPrice } from "../types/state.types";
import type { BandView, LevelColors, Note } from "../types/view.types";
import { cacheNotice, isNearExpiry, timeLeftMs } from "./cache.utils";
import { formatDollars, formatShortMinutes, formatTokens, percentOf } from "./format.utils";
import { findPrice, readDollars } from "./price.utils";

const FULL_PERCENT = 90;

const isNearlyFull = ({ tokens, window }: ContextReading): boolean => {
  return percentOf(tokens, window) >= FULL_PERCENT;
};

const markedIf = (isMarked: boolean, text: string): string => {
  return isMarked
    ? `${ESTIMATE_MARK}${text}`
    : text;
};

const cacheStatusOf = (cache: MayBeNull<CacheReading>, now: number, isMeasured: boolean): MayBeNull<Note> => {
  if (cache === null) {
    return null;
  }

  const timeLeft = timeLeftMs(cache, now);

  if (!cache.isWarm || (timeLeft !== null && timeLeft <= 0)) {
    return {
      level: LEVELS.PAST,
      text: `${cache.lifetime} cache expired`,
    };
  }

  if (timeLeft === null) {
    return {
      level: LEVELS.CALM,
      text: `${cache.lifetime} cache`,
    };
  }

  return {
    level: isNearExpiry(cache.lifetime, timeLeft)
      ? LEVELS.NEAR
      : LEVELS.CALM,
    text: `${cache.lifetime} cache ${markedIf(!isMeasured, formatShortMinutes(timeLeft))}`,
  };
};

const noticesOf = (snapshot: Snapshot, price: MayBeUndefined<ModelPrice>, isWorking: boolean): Note[] => {
  const { context, cache, now, model, options } = snapshot;
  const notices: Note[] = [];

  if (isNearlyFull(context)) {
    notices.push({
      level: LEVELS.PAST,
      text: `Context is ${percentOf(context.tokens, context.window)}% full. Auto-compact is close.`,
    });
  }

  const expiry = price === undefined || isWorking
    ? undefined
    : cacheNotice({
      cache,
      now,
      tokens: context.tokens,
      price,
    });

  if (expiry !== undefined) {
    notices.push(expiry);
  }

  if (model !== null && price === undefined) {
    notices.push({
      level: LEVELS.NOTE,
      text: `No price data for ${model}, so costs are not shown. Add its price in the "Extra model prices" option.`,
    });
  }

  const { unread } = options.extraPrices;

  if (unread.length > 0) {
    notices.push({
      level: LEVELS.NOTE,
      text: `Cannot read these extra model prices: ${unread.join(", ")}. Write each as model=input/output/cacheRead.`,
    });
  }

  return notices;
};

export const readBandView = (snapshot: Snapshot, isWorking: boolean): MayBeNull<BandView> => {
  const { tokens, window, isEstimated } = snapshot.context;

  if (window <= 0) {
    return null;
  }

  const price = findPrice(snapshot.model, tokens, snapshot.options.extraPrices.prices);
  const level = isNearlyFull(snapshot.context)
    ? LEVELS.PAST
    : LEVELS.CALM;
  const cost = price === undefined
    ? null
    : {
      level: LEVELS.NOTE,
      text: `${formatDollars(readDollars(tokens, price))}/req`,
    };
  const size = markedIf(isEstimated, formatTokens(tokens));

  return {
    level,
    share: Math.min(1, tokens / window),
    figure: `${size} of ${formatTokens(window)} · ${percentOf(tokens, window)}%`,
    cache: cacheStatusOf(snapshot.cache, snapshot.now, snapshot.isCacheMeasured),
    cost,
    notices: noticesOf(snapshot, price, isWorking),
  };
};

export const levelColorsOf = (surface: RenderSurface): LevelColors => {
  return surface === SURFACES.TERMINAL
    ? TERMINAL_LEVEL_COLORS
    : LEVEL_COLORS;
};
