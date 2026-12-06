import type { On } from "claude-code";

import { PROMPTS_KEPT } from "../constants/prompt.constants";
import { RECENT_REQUEST_COUNTS_KEY } from "../constants/store.constants";
import { setTurnRunning } from "../state/chat.state";
import { setPromptLog, setRecentRequestCounts } from "../state/prompt.state";
import { setSettings } from "../state/setting.state";
import { refreshAutoCompact } from "../utils/chat.utils";
import { foldAgentTurns, isAgentTurn } from "../utils/prompt.utils";
import { readSnapshot } from "../utils/snapshot.utils";
import { addToLastRecent, pushRecent, readSettings } from "../utils/store.utils";

export function onTurnComplete(on: On): void {
  on("turn.complete", async ($, e, next) => {
    if (e.agentId !== undefined) {
      return next(e);
    }

    const { promptLog, runningTurn } = await readSnapshot($);

    await setTurnRunning($, false);

    if (runningTurn.requests > 0) {
      await setPromptLog($, foldAgentTurns([...promptLog, runningTurn]).slice(-PROMPTS_KEPT));

      const counts = isAgentTurn(runningTurn.text)
        ? await addToLastRecent($, RECENT_REQUEST_COUNTS_KEY, runningTurn.requests)
        : await pushRecent($, RECENT_REQUEST_COUNTS_KEY, runningTurn.requests);

      await setRecentRequestCounts($, counts);
    }

    await refreshAutoCompact($);
    await setSettings($, await readSettings($));

    return next(e);
  });
}
