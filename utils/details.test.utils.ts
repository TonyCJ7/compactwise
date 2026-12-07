import type { RenderSurface } from "claude-code";
import type { Engine, FoundElement } from "claude-code/testing";

import {
  DETAILS_ACTIONS,
  DETAILS_PANE_ID,
  DETAILS_PANE_TITLE,
  LEVEL_DOT,
  MODE_ACTIONS_NAMES,
} from "../constants/view.constants";
import type { DetailsRenderProps, MountedDetails } from "../types/details.test.types";
import type { MayBeNull } from "../types/state.types";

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

export const IDLE_SWITCH = { key: DETAILS_ACTIONS.TOGGLE_IDLE };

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

export const modeTextsOf = async (pane: MountedDetails): Promise<string[]> => {
  const buttons = await Promise.all(MODE_ACTIONS_NAMES.map((key) => pane.find({ type: "Button", key })));

  return buttons.map((button) => button?.text ?? "");
};

// Outermost first: a Text that holds a dot is listed just before the dot's own Text.
export const dotAfter = (texts: FoundElement[], text: string): MayBeNull<FoundElement> => {
  const index = texts.findIndex((found) => found.text.includes(text));
  const next = texts[index + 1];

  if (index < 0 || next === undefined || next.text.trim() !== LEVEL_DOT) {
    return null;
  }

  return next;
};
