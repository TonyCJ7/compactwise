import type { RenderSurface } from "claude-code";
import type { Engine } from "claude-code/testing";

import { DETAILS_PANE_ID, DETAILS_PANE_TITLE } from "../constants/view.constants";
import type { DetailsRenderProps } from "../types/details.test.types";

export const DETAILS_PROPS: DetailsRenderProps = {
  title: DETAILS_PANE_TITLE,
  isFocused: true,
  bodyColumns: 100,
  placement: "inline",
  scroll: {
    offset: 0,
    bodyRows: 40,
  },
  view: {},
};

export const mountDetails = ($: Engine, surface: RenderSurface, change: Partial<DetailsRenderProps> = {}) => {
  return $.ui.mount({
    plugin: "compactwise",
    component: "Pane",
    surface,
    requestId: DETAILS_PANE_ID,
    props: {
      ...DETAILS_PROPS,
      ...change,
    },
  });
};
