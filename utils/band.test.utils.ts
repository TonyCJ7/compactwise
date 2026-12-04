import type { RenderSurface } from "claude-code";
import type { Engine } from "claude-code/testing";

import type { BandRenderProps } from "../types/band.test.types";

export const BAND_PROPS: BandRenderProps = {
  hasSurvey: false,
  isCollapsed: false,
  isWorking: false,
  maxRows: 20,
  bodyColumns: 120,
  scroll: {
    offset: 0,
    bodyRows: 20,
  },
  view: {},
};

export const mountBand = ($: Engine, surface: RenderSurface, change: Partial<BandRenderProps> = {}) => {
  return $.ui.mount({
    plugin: "compactwise",
    component: "AbovePrompt",
    surface,
    props: {
      ...BAND_PROPS,
      ...change,
    },
  });
};
