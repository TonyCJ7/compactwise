import type { On } from "claude-code";

import { PROMPTS_KEPT } from "../constants/prompt.constants";
import { setTurnRunning } from "../state/chat.state";
import { setPromptLog } from "../state/prompt.state";
import { foldAgentTurns } from "../utils/prompt.utils";
import { readSnapshot } from "../utils/snapshot.utils";

export function onTurnComplete(on: On): void {
  on("turn.complete", async ($, e, next) => {
    if (e.agentId !== undefined) {
      return next(e);
    }

    const { promptLog, runningTurn } = await readSnapshot($);

    await setTurnRunning($, false);

    if (runningTurn.requests > 0) {
      await setPromptLog($, foldAgentTurns([...promptLog, runningTurn]).slice(-PROMPTS_KEPT));
    }

    return next(e);
  });
}
