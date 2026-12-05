import type { RenderSurface } from "claude-code";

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

export const ESTIMATE_MARK = "~";

export const TICK_MS = MINUTE_MS;

export const SETTLE_MS = 3000;

export const TERMINAL_BAR_TRACK = "subtle";

export const TERMINAL_BAR_COLUMNS = 30;

export const TERMINAL_BAR_FULL_CELL = "█";

// The cell that ends the fill, by how many eighths of it are filled: none to seven.
export const TERMINAL_BAR_PART_CELLS = [" ", "▏", "▎", "▍", "▌", "▋", "▊", "▉"];

export const BAR_TRACK_FILL = "#808080";

export const BAR_TRACK_OPACITY = 0.3;

export const BAR_HEIGHT_PX = 6;

export const BAR_BASE_COLUMNS = 24;

export const BAR_RADIUS = 3;

export const BAR_MAX_WIDTH_PX = 4000;

export const BAR_VIEW_WIDTH = 600;

export const SURFACES = {
  TERMINAL: "terminal",
} as const satisfies Record<string, RenderSurface>;
