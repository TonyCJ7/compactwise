import type { On } from "claude-code";

import { readChatState, updateContext } from "../state/chat.state";
import { refreshAutoCompact, saveCacheReading } from "../utils/chat.utils";

export function onSessionMeasure(on: On): void {
  on("session.measure", async ($, e, next) => {
    const { tokens, window } = e.context;
    const stored = await readChatState($);

    await updateContext($, { window });

    // The event carries no breakdown, so a new window (another model) needs one quick reading of the threshold.
    if (window !== stored.context.window) {
      await refreshAutoCompact($);
    }

    if (tokens !== undefined) {
      await updateContext($, {
        tokens,
        isEstimated: false,
      });
    }

    if (e.changed.includes("promptCache")) {
      await saveCacheReading($, e.promptCache);
    }

    return next(e);
  });
}
