import type { AutoCompactMode, ModSettings } from "../types/state.types";

export const RECENT_REQUEST_COUNTS_KEY = "recentRequestCounts";

export const RECENT_COMPACTED_SIZES_KEY = "recentCompactedSizes";

export const SETTINGS_KEY = "settings";

export const AUTO_COMPACT_MODES = {
  OFF: "off",
  ASK: "ask",
  AUTO: "auto",
} as const satisfies Record<string, AutoCompactMode>;

export const AUTO_COMPACT_MODES_NAMES = Object.values(AUTO_COMPACT_MODES);

export const DEFAULT_SETTINGS = {
  mode: null,
  isIdleCompactOn: false,
} as const satisfies ModSettings;
