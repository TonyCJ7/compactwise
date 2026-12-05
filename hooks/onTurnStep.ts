import type { On } from "claude-code";

import { setAwaitingCompactedSize, setCompactedSizes } from "../state/budget.state";
import { setModel, updateContext } from "../state/chat.state";
import { addRequestToRunningTurn } from "../state/prompt.state";
import { lifetimeOf } from "../utils/cache.utils";
import { findPrice, usageDollars } from "../utils/price.utils";
import { readSnapshot } from "../utils/snapshot.utils";

export function onTurnStep(on: On): void {
  on("turn.step", async function* ($, e, next) {
    const response = yield* next(e);
    const { usage } = response;

    if (e.agentId !== undefined || usage === null) {
      return response;
    }

    const tokens = usage.input_tokens + usage.cache_read_input_tokens + usage.cache_creation_input_tokens;
    const { options, cache, isAwaitingCompactedSize } = await readSnapshot($);
    const price = findPrice(usage.model, tokens, options.extraPrices.prices);
    const dollars = price === undefined
      ? 0
      : usageDollars(usage, price, lifetimeOf(cache));

    await updateContext($, {
      tokens,
      isEstimated: false,
    });
    await setModel($, usage.model);
    await addRequestToRunningTurn($, dollars);

    if (isAwaitingCompactedSize) {
      await setCompactedSizes($, {
        contextTokens: tokens,
        writtenTokens: usage.cache_creation_input_tokens,
      });
      await setAwaitingCompactedSize($, false);
    }

    return response;
  });
}
