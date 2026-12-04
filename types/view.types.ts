import type { Color } from "claude-code";

import type { MapToUnion } from "./common.types";
import type { CacheReading, MayBeNull, ModelPrice } from "./state.types";
import type { LEVELS } from "../constants/view.constants";

export type Level = MapToUnion<typeof LEVELS>;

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
  notices: Note[];
};

export type CacheNoticeInput = {
  cache: MayBeNull<CacheReading>;
  now: number;
  tokens: number;
  price: ModelPrice;
};
