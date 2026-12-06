import type { Register } from "claude-code";

import { onPromptSubmit } from "./onPromptSubmit";
import { onRenderBand } from "./onRenderBand";
import { onRenderDetails } from "./onRenderDetails";
import { onSessionCompact } from "./onSessionCompact";
import { onSessionLoad } from "./onSessionLoad";
import { onSessionMeasure } from "./onSessionMeasure";
import { onSessionStart } from "./onSessionStart";
import { onTurnComplete } from "./onTurnComplete";
import { onTurnStart } from "./onTurnStart";
import { onTurnStep } from "./onTurnStep";

export const register: Register = (on, options) => {
  onSessionStart(on, options);
  onSessionLoad(on, options);
  onSessionMeasure(on);
  onSessionCompact(on);
  onTurnStart(on);
  onTurnStep(on);
  onTurnComplete(on);
  onPromptSubmit(on);
  onRenderBand(on);
  onRenderDetails(on);
};
