import type { On } from "claude-code";

import { PROMPTS_KEPT } from "../constants/prompt.constants";
import { RECENT_REQUEST_COUNTS_KEY } from "../constants/store.constants";
import { setTurnRunning } from "../state/chat.state";
import { changeTracking } from "../state/check.state";
import { setPromptLog, setRecentRequestCounts } from "../state/prompt.state";
import { refreshAutoCompact } from "../utils/chat.utils";
import { foldAgentTurns, isAgentTurn } from "../utils/prompt.utils";
import { refreshSettings } from "../utils/setting.utils";
import { readSnapshot } from "../utils/snapshot.utils";
import { addToLastRecent, pushRecent } from "../utils/store.utils";
import { hasOpenCheck, setActualRequests } from "../utils/tracking.utils";

export function onTurnComplete(on: On): void {
  on("turn.complete", async ($, e, next) => {
    if (e.agentId !== undefined) {
      return next(e);
    }

    const { promptLog, runningTurn, tracking } = await readSnapshot($);

    await setTurnRunning($, false);

    if (runningTurn.requests > 0) {
      await setPromptLog($, foldAgentTurns([...promptLog, runningTurn]).slice(-PROMPTS_KEPT));

      const isAgent = isAgentTurn(runningTurn.text);
      const counts = isAgent
        ? await addToLastRecent($, RECENT_REQUEST_COUNTS_KEY, runningTurn.requests)
        : await pushRecent($, RECENT_REQUEST_COUNTS_KEY, runningTurn.requests);

      await setRecentRequestCounts($, counts);

      if (!isAgent && hasOpenCheck(tracking)) {
        await changeTracking($, (kept) => setActualRequests(kept, runningTurn.requests));
      }
    }

    await refreshAutoCompact($);
    await refreshSettings($);

    return next(e);
  });
}
