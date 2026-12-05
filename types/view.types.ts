import type { Color } from "claude-code";

import type { MapToUnion } from "./common.types";
import type { CacheReading, MayBeNull, ModelPrice } from "./state.types";
import type { BAND_ACTIONS, DETAILS_ROW_LABELS, LEVELS } from "../constants/view.constants";

export type Level = MapToUnion<typeof LEVELS>;

export type BandAction = MapToUnion<typeof BAND_ACTIONS>;

export type BandButton = {
  action: BandAction;
  label: string;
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
};

export type DetailsRowLabel = MapToUnion<typeof DETAILS_ROW_LABELS>;

export type DetailsRow = {
  label: DetailsRowLabel;
  text: string;
  level: Level;
  share?: number;
};

export type PromptRow = {
  serial: string;
  text: string;
  isTyped: boolean;
  requests: string;
  dollars: string;
};

export type DetailsView = {
  heading: string;
  rows: DetailsRow[];
  prompts: PromptRow[];
};

export type CacheNoticeInput = {
  cache: MayBeNull<CacheReading>;
  now: number;
  tokens: number;
  price: ModelPrice;
};
