import type { RenderSurface } from "claude-code";

import type { AutoCompactMode } from "../types/state.types";
import type { ModeAction } from "../types/view.types";
import { MINUTE_MS } from "./cache.constants";
import { AUTO_COMPACT_MODES } from "./store.constants";

export const LEVELS = {
  CALM: "calm",
  NOTE: "note",
  NEAR: "near",
  PAST: "past",
} as const;

// Marks only, each 3:1 on a light and a dark pane: Cursor has no key for a warning, and the bar is an image.
export const LEVEL_COLORS = {
  [LEVELS.CALM]: "#359C44",
  [LEVELS.NOTE]: "#818A95",
  [LEVELS.NEAR]: "#B0811D",
  [LEVELS.PAST]: "#F85149",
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

export const MODE_ACTIONS = {
  MODE_OFF: "modeOff",
  MODE_ASK: "modeAsk",
  MODE_AUTO: "modeAuto",
} as const;

export const MODE_ACTIONS_NAMES = Object.values(MODE_ACTIONS);

export const MODE_BY_ACTION = {
  [MODE_ACTIONS.MODE_OFF]: AUTO_COMPACT_MODES.OFF,
  [MODE_ACTIONS.MODE_ASK]: AUTO_COMPACT_MODES.ASK,
  [MODE_ACTIONS.MODE_AUTO]: AUTO_COMPACT_MODES.AUTO,
} as const satisfies Record<ModeAction, AutoCompactMode>;

export const MODE_LABELS = {
  [AUTO_COMPACT_MODES.OFF]: "Off",
  [AUTO_COMPACT_MODES.ASK]: "Ask me each time",
  [AUTO_COMPACT_MODES.AUTO]: "Compact automatically",
} as const satisfies Record<AutoCompactMode, string>;

export const MODE_SETTING_LABEL = "Auto compact";

export const AUTO_COMPACT_NOTICE = "When your budget for this chat is used up, Compactwise can compact the chat before "
  + "your next prompt. To decide, it sends a short digest of the chat and your new prompt to Claude Sonnet through "
  + "your own Claude Code account. A check costs about 2 cents and holds your prompt for a few seconds. "
  + "A compact replaces the earlier messages with a summary.";

export const BAND_ACTIONS = {
  DETAILS: "details",
  COMPACT_NOW: "compactNow",
  COMPACT_THEN_SEND: "compactThenSend",
  SEND_AS_IS: "sendAsIs",
  ...MODE_ACTIONS,
} as const;

export const DETAILS_LABEL = "Details";

export const COMPACT_NOW_LABEL = "Compact now";

export const COMPACTING_TEXT = "Compacting…";

export const NO_COMPACT_NEEDED_TEXT = "no compact needed yet";

export const NOT_NEEDED_TEXT = "not needed yet";

export const NEXT_PROMPT_LEAD = "next prompt: ";

export const COMPACT_FIRST_TEXT = "compact first";

export const NEXT_PROMPT_BUDGET_LEAD = "next prompt budget ~";

export const COMPACT_IF_MORE_TEXT = "compact if more";

export const COMPACT_THEN_SEND_LABEL = "Compact, then send";

export const SEND_AS_IS_LABEL = "Send as it is";

export const CHECKING_TEXT = "Checking whether to compact first…";

export const ASKING_TEXT = "This looks like new work. Compact first?";

export const PROMPT_SENT_AS_IS_TEXT = "Your prompt was sent as it is.";

export const DETAILS_PANE_ID = "compactwise-details";

export const DETAILS_PANE_TITLE = "Compactwise";

export const DETAILS_ROW_LABELS = {
  CACHE: "Cache",
  CONTEXT: "Context",
  NOW: "Now",
  BUDGET: "Budget",
} as const;

export const TRACKING_ROW_LABELS = {
  SAVED: "Saved by compacting",
  CHECKS: "Checks",
  ESTIMATE: "",
} as const;

export const TRACKING_LABEL_COLUMNS = 21;

export const LEVEL_DOT = "●";

export const PROMPTS_HEADING = "Prompts since the last compact";

export const NO_PROMPTS_TEXT = "No prompt has finished since the last compact.";

export const NO_PROMPT_TEXT = "(no typed prompt)";

export const DETAILS_ACTIONS = {
  TOGGLE_IDLE: "toggleIdle",
  COMPACT_NOW: "compactNow",
  ...MODE_ACTIONS,
} as const;

export const MODE_HOTKEYS = {
  [MODE_ACTIONS.MODE_OFF]: "1",
  [MODE_ACTIONS.MODE_ASK]: "2",
  [MODE_ACTIONS.MODE_AUTO]: "3",
} as const satisfies Record<ModeAction, string>;

export const IDLE_HOTKEY = "i";

export const IDLE_SETTING_LABEL = "Idle compact";

export const IDLE_SETTING_TEXT = "Compact 2 minutes before the cache expires";

export const CHECKED_MARK = "[x]";

export const UNCHECKED_MARK = "[ ]";

export const CHECKBOX_PX = 16;

export const CHECKBOX_ON_COLOR = "#D56A47";

export const CHECKBOX_OFF_COLOR = "#767676";

export const CHECKBOX_OFF_COLOR_DARK = "#9A9A9A";

export const CHECKBOX_ON_SVG = "<svg xmlns=\"http://www.w3.org/2000/svg\""
  + ` width="${CHECKBOX_PX}" height="${CHECKBOX_PX}" viewBox="0 0 16 16">`
  + `<rect x="0.5" y="0.5" width="15" height="15" rx="3.5" fill="${CHECKBOX_ON_COLOR}" stroke="${CHECKBOX_ON_COLOR}"/>`
  + `<path d="M4 8.4l2.6 2.6L12 5.4" fill="none" stroke="#FFFFFF" stroke-width="1.8"`
  + ` stroke-linecap="round" stroke-linejoin="round"/>`
  + `</svg>`;

export const CHECKBOX_OFF_SVG = "<svg xmlns=\"http://www.w3.org/2000/svg\""
  + ` width="${CHECKBOX_PX}" height="${CHECKBOX_PX}" viewBox="0 0 16 16">`
  + `<style>.b{stroke:${CHECKBOX_OFF_COLOR}}`
  + `@media (prefers-color-scheme:dark){.b{stroke:${CHECKBOX_OFF_COLOR_DARK}}}</style>`
  + `<rect class="b" x="0.75" y="0.75" width="14.5" height="14.5" rx="3.5" fill="none" stroke-width="1.5"/>`
  + `</svg>`;

export const CHECKBOX_ALTS = {
  ON: "on",
  OFF: "off",
} as const;

export const CHOSEN_MARK = "(•)";

export const NOT_CHOSEN_MARK = "( )";

export const NOT_CHOSEN_OPTION = {
  value: "notChosen",
  label: "Not chosen",
};

export const SETTINGS_NOT_SAVED_TEXT = "The setting could not be saved. Try again.";

export const QUIET_COLOR = "inactive";

export const ACCENT_COLOR = "claude";

export const CARD_BASE_COLUMNS = 20;

export const CARD_PADDING_ROWS = 0.5;

export const ROW_GAP = 0.5;

export const TIGHT_ROW_GAP = 0.25;

export const SECTION_GAP = 1;

export const TERMINAL_SECTION_GAP = 2;

export const BAND_COLUMN_GAP = 2;

export const SURFACES = {
  TERMINAL: "terminal",
} as const satisfies Record<string, RenderSurface>;
