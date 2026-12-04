import { MINUTE_MS } from "./cache.constants";

export const LEVELS = {
  CALM: "calm",
  NOTE: "note",
  NEAR: "near",
  PAST: "past",
} as const;

// Raw colours: Cursor draws the theme's success, warning and error keys as plain text,
// and the bar is an image that cannot use theme keys at all.
export const LEVEL_COLORS = {
  [LEVELS.CALM]: "#3fb950",
  [LEVELS.NOTE]: "#8b949e",
  [LEVELS.NEAR]: "#d29922",
  [LEVELS.PAST]: "#f85149",
} as const;

export const TERMINAL_LEVEL_COLORS = {
  [LEVELS.CALM]: "success",
  [LEVELS.NOTE]: "text",
  [LEVELS.NEAR]: "warning",
  [LEVELS.PAST]: "error",
} as const;

export const PROMPT_PREVIEW_CHARACTERS = 60;

export const SMALLEST_SHOWN_DOLLARS = 0.01;

export const TICK_MS = MINUTE_MS;
