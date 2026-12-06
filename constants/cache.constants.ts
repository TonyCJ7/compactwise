import { CACHE_LIFETIMES } from "./price.constants";

export const LIFETIME_MS = {
  [CACHE_LIFETIMES.FIVE_MINUTES]: 300000,
  [CACHE_LIFETIMES.ONE_HOUR]: 3600000,
} as const;

export const EXPIRY_NOTICE_SHARE = 1 / 6;

export const SECOND_MS = 1000;

export const MINUTE_MS = 60 * SECOND_MS;

export const HOUR_MS = 60 * MINUTE_MS;

export const DAY_MS = 24 * HOUR_MS;

export const AGE_IN_DAYS_FROM_MS = 2 * DAY_MS;
