import type { Color, TextProps } from "claude-code";

import type { CostChart } from "./chart.types";
import type { MapToUnion } from "./common.types";
import type { CacheReading, MayBeNull, ModelPrice } from "./state.types";
import type {
  BAND_ACTIONS,
  DETAILS_ACTIONS,
  DETAILS_ROW_LABELS,
  LEVELS,
  MODE_ACTIONS,
  TRACKING_ROW_LABELS,
} from "../constants/view.constants";

export type Level = MapToUnion<typeof LEVELS>;

export type BandAction = MapToUnion<typeof BAND_ACTIONS>;

export type ModeAction = MapToUnion<typeof MODE_ACTIONS>;

export type BandButton = {
  action: BandAction;
  label: string;
  isMain: boolean;
};

export type BandQuestion = {
  text: string;
  buttons: BandButton[];
};

export type LevelColors = Record<Level, Color>;

export type Note = {
  level: Level;
  text: string;
  isStrong?: boolean;
};

export type BandView = {
  level: Level;
  share: number;
  figure: string;
  cache: MayBeNull<Note>;
  cost: MayBeNull<Note>;
  budget: MayBeNull<Note>;
  overspend: MayBeNull<Note>;
  buttons: BandButton[];
  notices: Note[];
  question: MayBeNull<BandQuestion>;
};

export type DetailsRowLabel = MapToUnion<typeof DETAILS_ROW_LABELS>;

export type CardText = {
  figure: string;
  unit: string;
  detail: string;
};

export type DetailsRow = {
  label: DetailsRowLabel;
  text: string;
  level: Level;
  share?: number;
  card: CardText;
};

export type TrackingRowLabel = MapToUnion<typeof TRACKING_ROW_LABELS>;

export type TrackingRow = {
  label: TrackingRowLabel;
  text: string;
};

export type PromptRow = {
  serial: string;
  text: string;
  isTyped: boolean;
  requests: string;
  dollars: string;
};

export type DetailsAction = MapToUnion<typeof DETAILS_ACTIONS>;

export type PaneButton = {
  action: DetailsAction;
  label: string;
  isMain: boolean;
};

export type SettingOption = {
  value: DetailsAction;
  label: string;
  mark: string;
  hotkey: string;
};

export type SettingView = {
  label: string;
  options: SettingOption[];
  chosen: MayBeNull<DetailsAction>;
};

export type DetailsView = {
  heading: string;
  rows: DetailsRow[];
  compact: MayBeNull<PaneButton>;
  chart: MayBeNull<CostChart>;
  prompts: PromptRow[];
  tracking: TrackingRow[];
  settings: SettingView[];
};

export type QuietText = Pick<TextProps, "dimColor" | "color">;

export type CacheNoticeInput = {
  cache: MayBeNull<CacheReading>;
  now: number;
  tokens: number;
  price: ModelPrice;
};
