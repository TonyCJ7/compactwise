import type { On } from "claude-code";

import { setPrecomputedSinceRequest } from "../state/budget.state";
import { afterCompact } from "../utils/compact.utils";

export function onSessionCompact(on: On): void {
  // A fault in the bookkeeping must not lose the compact: the `.catch` replays the engine's own result.
  on("session.compact", async ($, e, next) => {
    const result = await next(e);

    if (e.agentId !== undefined || result.skip !== undefined) {
      return result;
    }

    if (e.trigger === "precompute") {
      await setPrecomputedSinceRequest($, true);

      return result;
    }

    await afterCompact($, result.tokensAfter);

    return result;
  }).catch(($, e, next) => next(e));
}
