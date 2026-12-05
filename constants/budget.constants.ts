export const MESSAGES_ROW = "messages";

export const USED_KIND = "used";

export const ASSUMED_KEPT_BY_COMPACT_TOKENS = 55000;

export const ASSUMED_WRITTEN_SHARE = 0.75;

export const ASSUMED_SUMMARY_OUTPUT_TOKENS = 10000;

export const FULL_PERCENT = 90;

// Added before rounding down: 1.68 - 0.78 is 0.8999999999999999, which would give 14 requests of $0.06, not 15.
export const FLOAT_ERROR_ALLOWANCE = 1e-9;

export const RECENT_KEPT = 20;

export const LARGE_PROMPT_SHARE = 0.75;

export const LARGE_PROMPT_MIN_COUNTS = 5;

export const LARGE_PROMPT_START = 15;
