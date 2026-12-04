import type { On } from "claude-code";

import { afterCompact } from "../utils/compact.utils";

export function onSessionCompact(on: On): void {
  // A fault in the bookkeeping must not lose the compact: the `.catch` replays the engine's own result.
  on("session.compact", async ($, e, next) => {
    const result = await next(e);

    if (e.agentId !== undefined || e.trigger === "precompute" || result.skip !== undefined) {
      return result;
    }

    await afterCompact($, result.tokensAfter);

    return result;
  }).catch(($, e, next) => next(e));
}
