import { CACHE_LIFETIMES } from "./price.constants";

export const LIFETIME_MS = {
  [CACHE_LIFETIMES.FIVE_MINUTES]: 300000,
  [CACHE_LIFETIMES.ONE_HOUR]: 3600000,
} as const;

export const EXPIRY_NOTICE_SHARE = 1 / 6;

export const MINUTE_MS = 60000;
