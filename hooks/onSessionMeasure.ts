import type { On } from "claude-code";

import { setCache, setNow, updateContext } from "../state/chat.state";
import { toCacheReading } from "../utils/cache.utils";

export function onSessionMeasure(on: On): void {
  on("session.measure", async ($, e, next) => {
    const { tokens, window } = e.context;

    await updateContext($, { window });

    if (tokens !== undefined) {
      await updateContext($, { tokens });
    }

    if (e.changed.includes("promptCache")) {
      await setCache($, toCacheReading(e.promptCache));
      await setNow($, await $.clock.now());
    }

    return next(e);
  });
}
