import {
  CHART_AXIS_STEPS,
  CHART_BAR_MAX,
  CHART_BAR_SHARE,
  CHART_BASELINE,
  CHART_BASELINE_OPACITY,
  CHART_BLOCKS,
  CHART_COLUMNS,
  CHART_CORNER,
  CHART_FONT_SIZE,
  CHART_GAP_MIN_HEIGHT,
  CHART_GRID_OPACITY,
  CHART_HEADING,
  CHART_HEIGHT,
  CHART_LABEL_RISE,
  CHART_LEFT,
  CHART_MIN_AXIS_DOLLARS,
  CHART_MIN_SEGMENT_HEIGHT,
  CHART_PERIOD_KEPT_PROMPTS,
  CHART_PERIOD_SINCE_COMPACT,
  CHART_SEGMENT_GAP,
  CHART_SERIAL_DROP,
  CHART_SERIAL_EVERY_SECOND_ABOVE,
  CHART_STRONG_WEIGHT,
  CHART_STYLE,
  CHART_TICK_DROP,
  CHART_TICK_GAP,
  CHART_TOP,
  CHART_WIDTH,
  COST_PART_COLORS,
  COST_PART_LABELS,
  COST_PARTS_NAMES,
  TERMINAL_CHART_BLANK_CELL,
  TERMINAL_CHART_CELL_COLUMNS,
  TERMINAL_CHART_ROWS,
  UNSPLIT_COLOR,
  UNSPLIT_LABEL,
} from "../constants/chart.constants";
import { PROMPTS_KEPT } from "../constants/prompt.constants";
import type {
  ChartBand,
  ChartCell,
  ChartColumn,
  ChartLine,
  ChartSegment,
  CostChart,
  LegendEntry,
} from "../types/chart.types";
import type { CostParts, MayBeNull, PromptRecord } from "../types/state.types";
import { formatDollars } from "./format.utils";
import { partsDollars } from "./price.utils";

const FLOAT_NOISE = 1e-9;
const EIGHTHS = CHART_BLOCKS.length;
const HALF_CENTS_PER_DOLLAR = 50;

const stepValueOf = (step: number, exponent: number): number => {
  return exponent < 0
    ? step / 10 ** -exponent
    : step * 10 ** exponent;
};

// The middle tick is written to the cent, so an axis whose half is not whole cents is passed over.
const isHalfInWholeCents = (axisDollars: number): boolean => {
  const halfCents = axisDollars * HALF_CENTS_PER_DOLLAR;

  return Math.abs(halfCents - Math.round(halfCents)) < FLOAT_NOISE;
};

export const axisDollarsOf = (highest: number): number => {
  const target = Math.max(highest, CHART_MIN_AXIS_DOLLARS);
  const exponent = Math.floor(Math.log10(target));
  const fits = (step: number): boolean => {
    const axisDollars = stepValueOf(step, exponent);

    return axisDollars >= target * (1 - FLOAT_NOISE) && isHalfInWholeCents(axisDollars);
  };
  const step = CHART_AXIS_STEPS.find(fits) ?? CHART_AXIS_STEPS[CHART_AXIS_STEPS.length - 1] ?? 1;

  return stepValueOf(step, exponent);
};

const segmentsOf = (record: PromptRecord): ChartSegment[] => {
  const { parts } = record;

  if (parts === null) {
    const unsplit = {
      part: null,
      dollars: record.dollars,
    };

    return record.dollars > 0
      ? [unsplit]
      : [];
  }

  return COST_PARTS_NAMES
    .filter((part) => parts[part] > 0)
    .map((part) => ({
      part,
      dollars: parts[part],
    }));
};

const highestOf = (columns: ChartColumn[]): MayBeNull<ChartColumn> => {
  let highest: MayBeNull<ChartColumn> = null;

  for (const column of columns) {
    if (highest === null || column.dollars >= highest.dollars) {
      highest = column;
    }
  }

  return highest;
};

const legendOf = (promptLog: PromptRecord[], columns: ChartColumn[]): LegendEntry[] => {
  const splitParts = promptLog.flatMap((record) => (record.parts === null ? [] : [record.parts]));
  const sumOf = (part: keyof CostParts): number => splitParts.reduce((sum, parts) => sum + parts[part], 0);
  const splitDollars = splitParts.reduce((sum, parts) => sum + partsDollars(parts), 0);
  const partEntries = COST_PARTS_NAMES.map((part) => ({
    label: COST_PART_LABELS[part],
    color: COST_PART_COLORS[part],
    percent: Math.round((sumOf(part) / splitDollars) * 100),
  }));
  const hasUnsplitColumn = columns.some((column) => column.segments.some((segment) => segment.part === null));
  const unsplitEntry = {
    label: UNSPLIT_LABEL,
    color: UNSPLIT_COLOR,
    percent: null,
  };
  const unsplitEntries = hasUnsplitColumn
    ? [unsplitEntry]
    : [];

  return splitDollars > 0
    ? [...partEntries, ...unsplitEntries]
    : unsplitEntries;
};

export const readCostChart = (promptLog: PromptRecord[]): MayBeNull<CostChart> => {
  const firstShown = Math.max(0, promptLog.length - CHART_COLUMNS);
  const columns = promptLog.slice(firstShown).map((record, index) => ({
    serial: firstShown + index + 1,
    dollars: record.dollars,
    segments: segmentsOf(record),
  }));
  const highest = highestOf(columns);

  if (highest === null || highest.dollars <= 0) {
    return null;
  }

  return {
    columns,
    axisDollars: axisDollarsOf(highest.dollars),
    highest,
    legend: legendOf(promptLog, columns),
    period: promptLog.length < PROMPTS_KEPT
      ? CHART_PERIOD_SINCE_COMPACT
      : CHART_PERIOD_KEPT_PROMPTS,
    total: formatDollars(promptLog.reduce((sum, record) => sum + record.dollars, 0)),
  };
};

const segmentColorOf = (segment: ChartSegment): string => {
  return segment.part === null
    ? UNSPLIT_COLOR
    : COST_PART_COLORS[segment.part];
};

const fixed = (value: number): string => {
  return value.toFixed(1);
};

const slotWidthOf = (chart: CostChart): number => {
  return (CHART_WIDTH - CHART_LEFT) / chart.columns.length;
};

const centreOf = (chart: CostChart, index: number): number => {
  return CHART_LEFT + slotWidthOf(chart) * (index + 0.5);
};

const roundedTopPath = (left: number, top: number, width: number, height: number, color: string): string => {
  const radius = Math.min(CHART_CORNER, height);
  const bottom = top + height;
  const right = left + width;
  const corner = `A${fixed(radius)} ${fixed(radius)} 0 0 1`;
  const path = `M${fixed(left)} ${fixed(bottom)}V${fixed(top + radius)}${corner} ${fixed(left + radius)} ${fixed(top)}`
    + `H${fixed(right - radius)}${corner} ${fixed(right)} ${fixed(top + radius)}V${fixed(bottom)}Z`;

  return `<path d="${path}" fill="${color}"/>`;
};

const largestSegmentOf = (column: ChartColumn): MayBeNull<ChartSegment> => {
  let largest: MayBeNull<ChartSegment> = null;

  for (const segment of column.segments) {
    if (largest === null || segment.dollars > largest.dollars) {
      largest = segment;
    }
  }

  return largest;
};

const drawnSegmentsOf = (column: ChartColumn, scale: number): ChartSegment[] => {
  const tallEnough = column.segments.filter((segment) => segment.dollars * scale >= CHART_MIN_SEGMENT_HEIGHT);

  if (tallEnough.length > 0 || column.dollars <= 0) {
    return tallEnough;
  }

  const largest = largestSegmentOf(column);

  return largest === null
    ? []
    : [largest];
};

const columnShapes = (chart: CostChart, column: ChartColumn, index: number, scale: number): string[] => {
  const width = Math.min(CHART_BAR_MAX, slotWidthOf(chart) * CHART_BAR_SHARE);
  const left = centreOf(chart, index) - width / 2;
  const segments = drawnSegmentsOf(column, scale);
  const lastIndex = segments.length - 1;
  let below = 0;

  return segments.map((segment, segmentIndex) => {
    const bottom = CHART_BASELINE - below * scale;
    const fullHeight = segment.dollars * scale;
    const isTop = segmentIndex === lastIndex;
    const gap = !isTop && fullHeight >= CHART_GAP_MIN_HEIGHT
      ? CHART_SEGMENT_GAP
      : 0;
    const height = Math.max(1, fullHeight - gap);
    const top = bottom - height;
    const color = segmentColorOf(segment);

    below += segment.dollars;

    if (isTop) {
      return roundedTopPath(left, top, width, height, color);
    }

    return `<rect x="${fixed(left)}" y="${fixed(top)}" width="${fixed(width)}" height="${fixed(height)}" `
      + `fill="${color}"/>`;
  });
};

const inkText = (x: number, y: number, anchor: string, text: string, isStrong: boolean = false): string => {
  const weight = isStrong
    ? ` font-weight="${CHART_STRONG_WEIGHT}"`
    : "";

  return `<text x="${fixed(x)}" y="${fixed(y)}" text-anchor="${anchor}" font-size="${CHART_FONT_SIZE}"${weight} `
    + `class="i">${text}</text>`;
};

const gridLine = (y: number, opacity: number): string => {
  return `<line x1="${fixed(CHART_LEFT)}" y1="${fixed(y)}" x2="${fixed(CHART_WIDTH)}" y2="${fixed(y)}" `
    + `opacity="${opacity}" class="l"/>`;
};

const isSerialShown = (chart: CostChart, index: number): boolean => {
  const fromNewest = chart.columns.length - 1 - index;

  return chart.columns.length <= CHART_SERIAL_EVERY_SECOND_ABOVE || fromNewest % 2 === 0;
};

export const costChartSvg = (chart: CostChart): string => {
  const scale = (CHART_BASELINE - CHART_TOP) / chart.axisDollars;
  const size = `width="${CHART_WIDTH}" height="${CHART_HEIGHT}" viewBox="0 0 ${CHART_WIDTH} ${CHART_HEIGHT}"`;
  const grid = [chart.axisDollars / 2, chart.axisDollars].flatMap((dollars) => {
    const y = CHART_BASELINE - dollars * scale;

    return [
      gridLine(y, CHART_GRID_OPACITY),
      inkText(CHART_LEFT - CHART_TICK_GAP, y + CHART_TICK_DROP, "end", formatDollars(dollars)),
    ];
  });
  const shapes = chart.columns.flatMap((column, index) => columnShapes(chart, column, index, scale));
  const serials = chart.columns.flatMap((column, index) => {
    return isSerialShown(chart, index)
      ? [inkText(centreOf(chart, index), CHART_BASELINE + CHART_SERIAL_DROP, "middle", String(column.serial))]
      : [];
  });
  const highestIndex = chart.columns.indexOf(chart.highest);
  const highestTop = CHART_BASELINE - chart.highest.dollars * scale;
  const label = inkText(
    centreOf(chart, highestIndex),
    highestTop - CHART_LABEL_RISE,
    "middle",
    formatDollars(chart.highest.dollars),
    true,
  );

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" ${size} font-family="system-ui, sans-serif">`,
    CHART_STYLE,
    ...grid,
    gridLine(CHART_BASELINE, CHART_BASELINE_OPACITY),
    ...shapes,
    ...serials,
    label,
    "</svg>",
  ].join("");
};

const bandsOf = (column: ChartColumn, rowBottom: number, rowDollars: number, filled: number): ChartBand[] => {
  const bands: ChartBand[] = [];
  const lastIndex = column.segments.length - 1;
  let dollarsBelow = 0;
  let lowerEdge = 0;

  column.segments.forEach((segment, index) => {
    dollarsBelow += segment.dollars;

    const reached = Math.round(((dollarsBelow - rowBottom) / rowDollars) * EIGHTHS);
    const edge = index === lastIndex
      ? filled
      : Math.max(0, Math.min(filled, reached));

    if (edge > lowerEdge) {
      bands.push({
        color: segmentColorOf(segment),
        edge,
        height: edge - lowerEdge,
      });
      lowerEdge = edge;
    }
  });

  return bands;
};

// Of two bands of the same height the lower one wins, so a stable sort by height keeps it first.
const tallestOf = (bands: ChartBand[]): ChartBand[] => {
  return [...bands].sort((first, second) => second.height - first.height);
};

const blockTextOf = (eighths: number): string => {
  return (CHART_BLOCKS[eighths - 1] ?? "").repeat(TERMINAL_CHART_CELL_COLUMNS);
};

const cellOf = (column: ChartColumn, rowBottom: number, rowDollars: number, isBottomRow: boolean): ChartCell => {
  const rounded = Math.round(((column.dollars - rowBottom) / rowDollars) * EIGHTHS);
  const isForcedMinimum = isBottomRow && column.dollars > 0 && rounded < 1;

  if (isForcedMinimum) {
    const largest = largestSegmentOf(column);

    return {
      text: blockTextOf(1),
      color: largest === null
        ? null
        : segmentColorOf(largest),
      background: null,
    };
  }

  const filled = Math.max(0, Math.min(EIGHTHS, rounded));
  const bands = filled === 0
    ? []
    : bandsOf(column, rowBottom, rowDollars, filled);
  const [tallest, secondTallest] = tallestOf(bands);

  if (tallest === undefined) {
    return {
      text: TERMINAL_CHART_BLANK_CELL,
      color: null,
      background: null,
    };
  }

  if (filled < EIGHTHS) {
    return {
      text: blockTextOf(filled),
      color: tallest.color,
      background: null,
    };
  }

  // A full cell is a background, not "█": a font's block can be smaller than the cell and cut the bar in squares.
  if (secondTallest === undefined) {
    return {
      text: TERMINAL_CHART_BLANK_CELL,
      color: null,
      background: tallest.color,
    };
  }

  const isTallestLower = tallest.edge < secondTallest.edge;
  const lower = isTallestLower
    ? tallest
    : secondTallest;
  const upper = isTallestLower
    ? secondTallest
    : tallest;

  return {
    text: blockTextOf(lower.edge),
    color: lower.color,
    background: upper.color,
  };
};

const tickOf = (row: number, top: string, half: string): string => {
  if (row === 0) {
    return top;
  }

  if (row === TERMINAL_CHART_ROWS / 2) {
    return half;
  }

  return " ".repeat(top.length);
};

export const costChartLines = (chart: CostChart): ChartLine[] => {
  const rowDollars = chart.axisDollars / TERMINAL_CHART_ROWS;
  const tickWidth = Math.max(formatDollars(chart.axisDollars).length, formatDollars(chart.axisDollars / 2).length);
  const top = formatDollars(chart.axisDollars).padStart(tickWidth);
  const half = formatDollars(chart.axisDollars / 2).padStart(tickWidth);
  const rows = Array.from({ length: TERMINAL_CHART_ROWS }, (_, row) => {
    const rowBottom = rowDollars * (TERMINAL_CHART_ROWS - 1 - row);
    const isBottomRow = row === TERMINAL_CHART_ROWS - 1;

    return {
      tick: tickOf(row, top, half),
      cells: chart.columns.map((column) => cellOf(column, rowBottom, rowDollars, isBottomRow)),
    };
  });
  const serials = {
    tick: " ".repeat(tickWidth),
    cells: chart.columns.map((column) => ({
      text: String(column.serial).padStart(TERMINAL_CHART_CELL_COLUMNS),
      color: null,
      background: null,
    })),
  };

  return [...rows, serials];
};

export const costChartAlt = (chart: CostChart): string => {
  const summary = `${CHART_HEADING} ${chart.period}, ${chart.total} in all. `
    + `The highest is prompt ${chart.highest.serial} at ${formatDollars(chart.highest.dollars)}.`;
  const shares = chart.legend.flatMap((entry) => (entry.percent === null ? [] : [`${entry.label} ${entry.percent}%`]));

  return shares.length === 0
    ? summary
    : `${summary} ${shares.join(", ")}.`;
};
