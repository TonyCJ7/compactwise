import type { ModSettings } from "../types/state.types";

export const RECENT_REQUEST_COUNTS_KEY = "recentRequestCounts";

export const RECENT_COMPACTED_SIZES_KEY = "recentCompactedSizes";

export const SETTINGS_KEY = "settings";

export const DEFAULT_SETTINGS = { isIdleCompactOn: false } as const satisfies ModSettings;
