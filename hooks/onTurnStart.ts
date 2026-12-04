import type { On } from "claude-code";

import { setTurnRunning } from "../state/chat.state";
import { startRunningTurn } from "../state/prompt.state";
import { runningTurnTextOf } from "../utils/prompt.utils";
import { readSnapshot } from "../utils/snapshot.utils";

export function onTurnStart(on: On): void {
  on("turn.start", async ($, e, next) => {
    if (e.agentId === undefined) {
      const { options } = await readSnapshot($);

      await setTurnRunning($, true);
      await startRunningTurn($, runningTurnTextOf(e.text, options.keepsPromptText));
    }

    return next(e);
  });
}
