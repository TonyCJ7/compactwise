import { PROMPTS_KEPT } from "./prompt.constants";
import type { CostPartName } from "../types/chart.types";
import type { CostParts } from "../types/state.types";

export const COST_PARTS = {
  CACHE_READ: "cacheRead",
  CACHE_WRITE: "cacheWrite",
  OUTPUT: "output",
  INPUT: "input",
} as const satisfies Record<string, keyof CostParts>;

export const COST_PARTS_NAMES = Object.values(COST_PARTS);

export const COST_PART_COLORS = {
  [COST_PARTS.CACHE_READ]: "#D56A47",
  [COST_PARTS.CACHE_WRITE]: "#4A90D9",
  [COST_PARTS.OUTPUT]: "#A58526",
  [COST_PARTS.INPUT]: "#9A6FD0",
} as const satisfies Record<CostPartName, string>;

export const COST_PART_LABELS = {
  [COST_PARTS.CACHE_READ]: "cache read",
  [COST_PARTS.CACHE_WRITE]: "cache write",
  [COST_PARTS.OUTPUT]: "output",
  [COST_PARTS.INPUT]: "new input",
} as const satisfies Record<CostPartName, string>;

export const UNSPLIT_COLOR = "#7D7D7D";

export const UNSPLIT_LABEL = "not split";

export const CHART_INK = "#595959";

export const CHART_INK_DARK = "#B0B0B0";

export const CHART_STYLE = `<style>.i{fill:${CHART_INK}}.l{stroke:${CHART_INK}}`
  + `@media (prefers-color-scheme:dark){.i{fill:${CHART_INK_DARK}}.l{stroke:${CHART_INK_DARK}}}</style>`;

export const CHART_COLUMNS = 16;

export const CHART_AXIS_STEPS = [1, 1.5, 2, 3, 4, 5, 6, 8, 10];

export const CHART_MIN_AXIS_DOLLARS = 0.02;

export const CHART_SERIAL_EVERY_SECOND_ABOVE = 12;

export const CHART_WIDTH = 420;

export const CHART_HEIGHT = 162;

export const CHART_LEFT = 38;

export const CHART_TOP = 16;

export const CHART_BASELINE = 142;

export const CHART_BAR_SHARE = 0.5;

export const CHART_BAR_MAX = 24;

export const CHART_SEGMENT_GAP = 2;

export const CHART_GAP_MIN_HEIGHT = 8;

export const CHART_MIN_SEGMENT_HEIGHT = 0.5;

export const CHART_CORNER = 3;

export const CHART_FONT_SIZE = 10;

export const CHART_GRID_OPACITY = 0.22;

export const CHART_BASELINE_OPACITY = 0.55;

export const CHART_LABEL_RISE = 5;

export const CHART_STRONG_WEIGHT = 600;

export const CHART_TICK_GAP = 4;

export const CHART_TICK_DROP = 3.5;

export const CHART_SERIAL_DROP = 14;

export const TERMINAL_CHART_ROWS = 6;

export const TERMINAL_CHART_CELL_COLUMNS = 2;

export const TERMINAL_CHART_BLANK_CELL = " ".repeat(TERMINAL_CHART_CELL_COLUMNS);

export const CHART_BLOCKS = "▁▂▃▄▅▆▇█";

export const CHART_HEADING = "Cost per prompt";

export const CHART_PERIOD_SINCE_COMPACT = "since the last compact";

export const CHART_PERIOD_KEPT_PROMPTS = `over the newest ${PROMPTS_KEPT} prompts`;

export const CHART_LEGEND_MARK = "■";
