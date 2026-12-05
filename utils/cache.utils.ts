import type { SessionPromptCache } from "claude-code";

import { EXPIRY_NOTICE_SHARE, LIFETIME_MS } from "../constants/cache.constants";
import { CACHE_LIFETIMES } from "../constants/price.constants";
import { LEVELS, SMALLEST_SHOWN_DOLLARS } from "../constants/view.constants";
import type { MayBeUndefined } from "../types/common.types";
import type { CacheLifetime, CacheReading, MayBeNull } from "../types/state.types";
import type { CacheNoticeInput, Note } from "../types/view.types";
import { formatAge, formatDollars, formatMinutes, formatTokens } from "./format.utils";
import { writeDollars } from "./price.utils";

export const toCacheReading = (promptCache: MayBeUndefined<SessionPromptCache>): MayBeNull<CacheReading> => {
  if (promptCache === undefined) {
    return null;
  }

  return {
    lifetime: promptCache.ttl,
    expiresAt: promptCache.expiresAt ?? null,
    isWarm: promptCache.isWarm,
  };
};

export const lifetimeOf = (cache: MayBeNull<CacheReading>): CacheLifetime => {
  return cache?.lifetime ?? CACHE_LIFETIMES.ONE_HOUR;
};

export const timeLeftMs = (cache: MayBeNull<CacheReading>, now: number): MayBeNull<number> => {
  if (cache === null || cache.expiresAt === null) {
    return null;
  }

  return cache.expiresAt - now;
};

export const isNearExpiry = (lifetime: CacheLifetime, timeLeft: number): boolean => {
  return timeLeft > 0 && timeLeft <= LIFETIME_MS[lifetime] * EXPIRY_NOTICE_SHARE;
};

export const cacheNotice = ({ cache, now, tokens, price }: CacheNoticeInput): MayBeUndefined<Note> => {
  const timeLeft = timeLeftMs(cache, now);

  if (timeLeft === null) {
    return undefined;
  }

  const lifetime = lifetimeOf(cache);
  const rebuildDollars = writeDollars(tokens, price, lifetime);

  if (rebuildDollars < SMALLEST_SHOWN_DOLLARS) {
    return undefined;
  }

  const rebuildCost = formatDollars(rebuildDollars);
  const rebuild = `the next prompt rebuilds all ${formatTokens(tokens)}, an estimated ${rebuildCost} at list price`;

  if (timeLeft <= 0) {
    return {
      level: LEVELS.PAST,
      text: `Cache expired ${formatAge(-timeLeft)} ago: ${rebuild}.`,
    };
  }

  if (isNearExpiry(lifetime, timeLeft)) {
    return {
      level: LEVELS.NEAR,
      text: `Cache expires in about ${formatMinutes(timeLeft)}. After that ${rebuild}.`,
    };
  }

  return undefined;
};
