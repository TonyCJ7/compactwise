import type { On, PluginOptions, Timer } from "claude-code";

import { CHECK_STATUSES } from "../constants/check.constants";
import { TICK_MS } from "../constants/view.constants";
import { clearCompacting } from "../state/budget.state";
import { setNow } from "../state/chat.state";
import { readCheckState } from "../state/check.state";
import type { MayBeUndefined } from "../types/common.types";
import { refreshEstimatedSize, startChat, toModOptions } from "../utils/chat.utils";
import { sendHeldSoon } from "../utils/held.utils";

export function onSessionStart(on: On, options: PluginOptions): void {
  const modOptions = toModOptions(options);
  let tick: MayBeUndefined<Timer>;

  on("session.start", async ($, e, next) => {
    await startChat($, modOptions);
    // The state outlives a reload, and the engine call that set the flag does not.
    await clearCompacting($);

    const { checkStatus, heldPrompts } = await readCheckState($);

    if (checkStatus !== CHECK_STATUSES.IDLE || heldPrompts.length > 0) {
      sendHeldSoon($);
    }

    tick?.cancel();
    tick = $.clock.every(TICK_MS, async () => {
      await setNow($, await $.clock.now());
      await refreshEstimatedSize($);
    });

    return next(e);
  });
}
