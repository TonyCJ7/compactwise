import type { MapToUnion } from "./common.types";
import type { MayBeNull } from "./state.types";
import type { COST_PARTS } from "../constants/chart.constants";

export type CostPartName = MapToUnion<typeof COST_PARTS>;

export type ChartSegment = {
  part: MayBeNull<CostPartName>;
  dollars: number;
};

export type ChartColumn = {
  serial: number;
  dollars: number;
  segments: ChartSegment[];
};

export type LegendEntry = {
  label: string;
  color: string;
  percent: MayBeNull<number>;
};

export type CostChart = {
  columns: ChartColumn[];
  axisDollars: number;
  highest: ChartColumn;
  legend: LegendEntry[];
  period: string;
  total: string;
};

export type ChartBand = {
  color: string;
  edge: number;
  height: number;
};

export type ChartCell = {
  text: string;
  color: MayBeNull<string>;
  background: MayBeNull<string>;
};

export type ChartLine = {
  tick: string;
  cells: ChartCell[];
};
