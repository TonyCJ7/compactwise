import { expect, test } from "claude-code/testing";

import {
  CHART_PERIOD_KEPT_PROMPTS,
  CHART_BASELINE,
  CHART_PERIOD_SINCE_COMPACT,
  CHART_STYLE,
  CHART_TOP,
  COST_PART_COLORS,
  COST_PART_LABELS,
  COST_PARTS,
  UNSPLIT_COLOR,
  UNSPLIT_LABEL,
} from "../../constants/chart.constants";
import { EMPTY_PARTS, PROMPTS_KEPT } from "../../constants/prompt.constants";
import type { ChartCell, CostChart, CostPartName } from "../../types/chart.types";
import type { CostParts, PromptRecord } from "../../types/state.types";
import { HIGHEST_SAMPLE_PROMPT, partsOf, promptOf, SAMPLE_PROMPTS, SAMPLE_RECT } from "../chart.test.utils";
import { axisDollarsOf, costChartAlt, costChartLines, costChartSvg, readCostChart } from "../chart.utils";
import { expectDollars } from "../money.test.utils";
import { partsDollars } from "../price.utils";

const cacheReadPromptOf = (dollars: number): PromptRecord => {
  return promptOf("read the notes", 1, dollars, partsOf(dollars, 0, 0, 0));
};

const oldPromptOf = (dollars: number): PromptRecord => {
  return promptOf("a prompt kept before the split", 1, dollars, null);
};

const chartOf = (promptLog: PromptRecord[]): CostChart => {
  const chart = readCostChart(promptLog);

  if (chart === null) {
    throw new Error("The prompt list gave no chart.");
  }

  return chart;
};

const cellOf = (text: string, part: CostPartName): ChartCell => {
  return {
    text,
    color: COST_PART_COLORS[part],
    background: null,
  };
};

const fullCellOf = (part: CostPartName): ChartCell => {
  return {
    text: "  ",
    color: null,
    background: COST_PART_COLORS[part],
  };
};

const twoPartCellOf = (text: string, lower: CostPartName, upper: CostPartName): ChartCell => {
  return {
    text,
    color: COST_PART_COLORS[lower],
    background: COST_PART_COLORS[upper],
  };
};

const dollarsOfUnits = (units: number): number => {
  return units / (CHART_BASELINE - CHART_TOP);
};

const imageBesideOneDollar = (parts: CostParts): string => {
  const dollars = partsDollars(parts);

  return costChartSvg(chartOf([cacheReadPromptOf(1), promptOf("a small prompt", 1, dollars, parts)]));
};

const SAMPLE_LABEL = "<text x=\"252.9\" y=\"26.1\" text-anchor=\"middle\" font-size=\"10\" font-weight=\"600\" "
  + "class=\"i\">$1.32</text>";
const SERIAL_TEXT = /<text [^>]*font-size="10" class="i">\d+<\/text>/g;
const EMPTY_CELL: ChartCell = {
  text: "  ",
  color: null,
  background: null,
};
const ONE_PIXEL_TOP = "<path d=\"M312.5 142.0V142.0A1.0 1.0 0 0 1 313.5 141.0H335.5A1.0 1.0 0 0 1 336.5 142.0"
  + "V142.0Z\" fill=\"#D56A47\"/>";

test("the axis is the smallest step times a power of ten that is not below the highest column", () => {
  expectDollars(axisDollarsOf(1.32), 1.5);
  expectDollars(axisDollarsOf(1.5), 1.5);
  expectDollars(axisDollarsOf(1.51), 2);
  expectDollars(axisDollarsOf(12), 15);
  expectDollars(axisDollarsOf(100), 100);
});

test("the axis never goes below two cents", () => {
  expectDollars(axisDollarsOf(0.004), 0.02);
  expectDollars(axisDollarsOf(0), 0.02);
});

test("a sum of cents that should equal a step does not jump to the next step", () => {
  expectDollars(axisDollarsOf(0.1 + 0.2), 0.3);
  expectDollars(axisDollarsOf(0.01 + 0.05), 0.06);
});

test("the axis passes over a step whose half is not whole cents, so the middle tick is exact", () => {
  expectDollars(axisDollarsOf(0.025), 0.04);
  expectDollars(axisDollarsOf(0.045), 0.06);
  expectDollars(axisDollarsOf(0.12), 0.2);
  expectDollars(axisDollarsOf(0.07 + 0.08), 0.2);
  expectDollars(axisDollarsOf(0.2), 0.2);

  const lines = costChartLines(chartOf([cacheReadPromptOf(0.12)]));

  expect(lines[0]?.tick).toBe("$0.20");
  expect(lines[3]?.tick).toBe("$0.10");
  expect(costChartSvg(chartOf([cacheReadPromptOf(0.025)]))).toContain(">$0.02<");
});

test("the total is named for the newest kept prompts once the list is full", () => {
  const almostFull = Array.from({ length: PROMPTS_KEPT - 1 }, () => cacheReadPromptOf(0.5));
  const full = [...almostFull, cacheReadPromptOf(0.5)];

  expect(chartOf(almostFull).period).toBe(CHART_PERIOD_SINCE_COMPACT);
  expect(chartOf(full).period).toBe(CHART_PERIOD_KEPT_PROMPTS);
  expect(costChartAlt(chartOf(full))).toBe("Cost per prompt over the newest 50 prompts, $25.00 in all. "
    + "The highest is prompt 50 at $0.50. cache read 100%, cache write 0%, output 0%, new input 0%.");
});

test("the sample prompts give eight columns, the highest, the axis, the total and the legend", () => {
  const chart = chartOf(SAMPLE_PROMPTS);

  expect(chart.columns.map((column) => column.serial)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  expect(chart.highest.serial).toBe(5);
  expectDollars(chart.axisDollars, 1.5);
  expect(chart.total).toBe("$4.42");
  expect(chart.legend).toEqual([
    {
      label: COST_PART_LABELS[COST_PARTS.CACHE_READ],
      color: COST_PART_COLORS[COST_PARTS.CACHE_READ],
      percent: 65,
    },
    {
      label: COST_PART_LABELS[COST_PARTS.CACHE_WRITE],
      color: COST_PART_COLORS[COST_PARTS.CACHE_WRITE],
      percent: 14,
    },
    {
      label: COST_PART_LABELS[COST_PARTS.OUTPUT],
      color: COST_PART_COLORS[COST_PARTS.OUTPUT],
      percent: 19,
    },
    {
      label: COST_PART_LABELS[COST_PARTS.INPUT],
      color: COST_PART_COLORS[COST_PARTS.INPUT],
      percent: 2,
    },
  ]);
});

test("a column stacks one segment per part above $0, from cache read up", () => {
  const chart = chartOf(SAMPLE_PROMPTS);

  expect(chart.columns[4]?.segments.map((segment) => segment.part)).toEqual([
    COST_PARTS.CACHE_READ,
    COST_PARTS.CACHE_WRITE,
    COST_PARTS.OUTPUT,
    COST_PARTS.INPUT,
  ]);
  expect(chart.columns[6]?.segments.map((segment) => segment.part)).toEqual([
    COST_PARTS.CACHE_READ,
    COST_PARTS.CACHE_WRITE,
    COST_PARTS.OUTPUT,
  ]);
});

test("an empty list or columns of $0 give no chart", () => {
  const freePrompts = Array.from({ length: 8 }, () => promptOf("ask a model with no price", 2, 0, EMPTY_PARTS));

  expect(readCostChart([])).toBeNull();
  expect(readCostChart(freePrompts)).toBeNull();
});

test("twenty records show the newest sixteen, and the total is the sum of all twenty", () => {
  const promptLog = Array.from({ length: 20 }, (_, index) => cacheReadPromptOf((index + 1) / 100));
  const withOldFirst = [oldPromptOf(0.01), ...promptLog.slice(1)];
  const chart = chartOf(withOldFirst);

  expect(chart.columns.map((column) => column.serial)).toEqual([
    5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
  ]);
  expect(chart.total).toBe("$2.10");
  expect(chart.legend.map((entry) => entry.percent)).toEqual([100, 0, 0, 0]);
});

test("an old record among the shown columns gives one grey segment and the not split entry", () => {
  const chart = chartOf([...SAMPLE_PROMPTS.slice(0, 3), oldPromptOf(0.6), ...SAMPLE_PROMPTS.slice(3)]);

  expect(chart.columns[3]?.segments).toEqual([
    {
      part: null,
      dollars: 0.6,
    },
  ]);
  expect(chart.legend).toHaveLength(5);
  expect(chart.legend[4]).toEqual({
    label: UNSPLIT_LABEL,
    color: UNSPLIT_COLOR,
    percent: null,
  });
  expect(chart.legend[0]?.percent).toBe(65);
});

test("only old records give the not split entry alone", () => {
  const chart = chartOf([oldPromptOf(0.4), oldPromptOf(0.6)]);

  expect(chart.legend).toEqual([
    {
      label: UNSPLIT_LABEL,
      color: UNSPLIT_COLOR,
      percent: null,
    },
  ]);
});

test("of two columns with the same highest total, the newer is the highest", () => {
  const chart = chartOf([0.5, 0.8, 0.3, 0.8, 0.2].map(cacheReadPromptOf));

  expect(chart.highest.serial).toBe(4);
});

test("the image of the sample prompts holds the cache read of prompt 5 and its label", () => {
  const image = costChartSvg(chartOf(SAMPLE_PROMPTS));

  expect(image.startsWith("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"420\" height=\"162\" ")).toBe(true);
  expect(image).toContain(SAMPLE_RECT);
  expect(image).toContain(SAMPLE_LABEL);
  expect(image).toContain(">$0.75</text>");
  expect(image).toContain(">$1.50</text>");
  expect(image.match(SERIAL_TEXT)).toHaveLength(8);
  expect(image).not.toContain("<title");
});

test("the image's texts and lines take their ink from its one style element", () => {
  const image = costChartSvg(chartOf(SAMPLE_PROMPTS));

  expect(image.indexOf(CHART_STYLE)).toBeGreaterThan(0);
  expect(image.split("<style").length).toBe(2);
  expect(image).not.toMatch(/<(text|line) [^>]*(fill|stroke)=/);
  expect(image).not.toMatch(/<text (?![^>]*class="i")[^>]*>/);
  expect(image).not.toMatch(/<line (?![^>]*class="l")[^>]*>/);
});

test("above twelve columns every second serial is written, counted back from the newest", () => {
  const serialsOf = (count: number): string[] => {
    const image = costChartSvg(chartOf(Array.from({ length: count }, () => cacheReadPromptOf(0.1))));

    return (image.match(SERIAL_TEXT) ?? []).map((text) => text.replace(/<[^>]+>/g, ""));
  };

  expect(serialsOf(13)).toEqual(["1", "3", "5", "7", "9", "11", "13"]);
  expect(serialsOf(14)).toEqual(["2", "4", "6", "8", "10", "12", "14"]);
  expect(serialsOf(12)).toHaveLength(12);
});

test("a column of one segment under 1 pixel is drawn 1 high", () => {
  const image = costChartSvg(chartOf([HIGHEST_SAMPLE_PROMPT, cacheReadPromptOf(0.001)]));

  expect(image).toContain(ONE_PIXEL_TOP);
});

test("a column of small parts is drawn as a solid stack, with the round top on the last piece drawn", () => {
  const image = imageBesideOneDollar(partsOf(
    dollarsOfUnits(6),
    dollarsOfUnits(3.2),
    dollarsOfUnits(3.8),
    dollarsOfUnits(0.05),
  ));

  expect(image).toContain("<rect x=\"312.5\" y=\"136.0\" width=\"24.0\" height=\"6.0\" fill=\"#D56A47\"/>");
  expect(image).toContain("<rect x=\"312.5\" y=\"132.8\" width=\"24.0\" height=\"3.2\" fill=\"#4A90D9\"/>");
  expect(image).toMatch(/<path d="M312\.5 132\.8V[^"]* 129\.0H[^"]*" fill="#A58526"\/>/);
  expect(image).not.toContain(COST_PART_COLORS[COST_PARTS.INPUT]);
});

test("a piece under another loses the gap from 8 units up and keeps it below", () => {
  const eight = imageBesideOneDollar(partsOf(dollarsOfUnits(8), 0, dollarsOfUnits(4), 0));
  const underEight = imageBesideOneDollar(partsOf(dollarsOfUnits(7.9), 0, dollarsOfUnits(4), 0));

  expect(eight).toContain("<rect x=\"312.5\" y=\"136.0\" width=\"24.0\" height=\"6.0\" fill=\"#D56A47\"/>");
  expect(underEight).toContain("<rect x=\"312.5\" y=\"134.1\" width=\"24.0\" height=\"7.9\" fill=\"#D56A47\"/>");
});

test("a column whose parts are all too small to draw shows its largest part alone", () => {
  const image = imageBesideOneDollar(partsOf(dollarsOfUnits(0.3), 0, dollarsOfUnits(0.2), 0));

  expect(image).toContain(ONE_PIXEL_TOP);
  expect(image).not.toContain(COST_PART_COLORS[COST_PARTS.OUTPUT]);
});

test("the terminal lines of the sample prompts have the two ticks and the serials", () => {
  const lines = costChartLines(chartOf(SAMPLE_PROMPTS));

  expect(lines.map((line) => line.tick)).toEqual(["$1.50", "     ", "     ", "$0.75", "     ", "     ", "     "]);
  expect(lines[6]?.cells).toEqual([" 1", " 2", " 3", " 4", " 5", " 6", " 7", " 8"].map((text) => ({
    text,
    color: null,
    background: null,
  })));
});

test("a full cell where two parts meet draws the lower in the glyph and the upper behind it", () => {
  const lines = costChartLines(chartOf(SAMPLE_PROMPTS));
  const prompt5 = lines.slice(0, 6).map((line) => line.cells[4]);
  const prompt7 = lines.slice(0, 6).map((line) => line.cells[6]);

  expect(prompt5).toEqual([
    cellOf("▂▂", COST_PARTS.OUTPUT),
    twoPartCellOf("▁▁", COST_PARTS.CACHE_WRITE, COST_PARTS.OUTPUT),
    twoPartCellOf("▄▄", COST_PARTS.CACHE_READ, COST_PARTS.CACHE_WRITE),
    fullCellOf(COST_PARTS.CACHE_READ),
    fullCellOf(COST_PARTS.CACHE_READ),
    fullCellOf(COST_PARTS.CACHE_READ),
  ]);
  expect(prompt7).toEqual([
    EMPTY_CELL,
    EMPTY_CELL,
    EMPTY_CELL,
    EMPTY_CELL,
    EMPTY_CELL,
    cellOf("▆▆", COST_PARTS.CACHE_READ),
  ]);
});

test("a full cell of one part is two spaces on the part's colour, and a cell one eighth short is a glyph", () => {
  const eighth = 1.5 / 6 / 8;
  const lines = costChartLines(chartOf([HIGHEST_SAMPLE_PROMPT, cacheReadPromptOf(15 * eighth)]));

  expect(lines[5]?.cells[1]).toEqual(fullCellOf(COST_PARTS.CACHE_READ));
  expect(lines[4]?.cells[1]).toEqual(cellOf("▇▇", COST_PARTS.CACHE_READ));
});

test("of three parts in a full cell the two tallest are drawn, the lower one winning a tie", () => {
  const eighth = 1.5 / 6 / 8;
  const parts = partsOf(2 * eighth, 2 * eighth, 4 * eighth, 0);
  const lines = costChartLines(chartOf([HIGHEST_SAMPLE_PROMPT, promptOf("three parts", 1, 8 * eighth, parts)]));

  expect(lines[5]?.cells[1]).toEqual(twoPartCellOf("▂▂", COST_PARTS.CACHE_READ, COST_PARTS.OUTPUT));
});

test("a tiny prompt next to a large one still draws one eighth in the bottom row", () => {
  const lines = costChartLines(chartOf([HIGHEST_SAMPLE_PROMPT, cacheReadPromptOf(0.001)]));

  expect(lines[5]?.cells[1]).toEqual(cellOf("▁▁", COST_PARTS.CACHE_READ));
  expect(lines[4]?.cells[1]).toEqual(EMPTY_CELL);
});

test("a tiny column of four parts takes the colour of its largest part in the bottom row", () => {
  const tiny = promptOf("a tiny prompt", 1, 0.01, partsOf(0.008, 0.0005, 0.001, 0.0005));
  const lines = costChartLines(chartOf([HIGHEST_SAMPLE_PROMPT, tiny]));

  expect(lines[5]?.cells[1]).toEqual(cellOf("▁▁", COST_PARTS.CACHE_READ));
});

test("the sentence names the total, the highest prompt and the shares", () => {
  expect(costChartAlt(chartOf(SAMPLE_PROMPTS))).toBe("Cost per prompt since the last compact, $4.42 in all. "
    + "The highest is prompt 5 at $1.32. cache read 65%, cache write 14%, output 19%, new input 2%.");
});

test("with no split the sentence ends after the highest prompt", () => {
  expect(costChartAlt(chartOf([oldPromptOf(0.4), oldPromptOf(0.6)]))).toBe(
    "Cost per prompt since the last compact, $1.00 in all. The highest is prompt 2 at $0.60.",
  );
});
