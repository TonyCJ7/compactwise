import type { On } from "claude-code";

import { EMPTY_PARTS } from "../constants/prompt.constants";
import { RECENT_COMPACTED_SIZES_KEY } from "../constants/store.constants";
import {
  addCarried,
  setAwaitingCompactedSize,
  setCompactedSizes,
  setPrecomputedSinceRequest,
  setRecentCompactedSizes,
} from "../state/budget.state";
import { setModel, updateContext } from "../state/chat.state";
import { changeTracking } from "../state/check.state";
import { addRequestToRunningTurn } from "../state/prompt.state";
import { extraDollarsAt } from "../utils/budget.utils";
import { lifetimeOf } from "../utils/cache.utils";
import { saveCacheReading } from "../utils/chat.utils";
import { findPrice, promptTokensOf, readDollars, usageParts, writeDollars } from "../utils/price.utils";
import { readSnapshot } from "../utils/snapshot.utils";
import { pushRecent } from "../utils/store.utils";
import { addAvoided, addCompactionDollars, isReturnCold } from "../utils/tracking.utils";

export function onTurnStep(on: On): void {
  on("turn.step", async function* ($, e, next) {
    const response = yield* next(e);
    const { usage } = response;

    if (e.agentId !== undefined || usage === null) {
      return response;
    }

    const tokens = promptTokensOf(usage);
    const snapshot = await readSnapshot($);
    const { options, cache, isAwaitingCompactedSize, tracking } = snapshot;
    const price = findPrice(usage.model, tokens, options.extraPrices.prices);
    const lifetime = lifetimeOf(cache);
    const parts = price === undefined
      ? EMPTY_PARTS
      : usageParts(usage, price, lifetime);

    await updateContext($, {
      tokens,
      isEstimated: false,
    });
    await setModel($, usage.model);
    await addRequestToRunningTurn($, parts);

    // `session.measure` brings a new reading only after the turn; each request moves the expiry.
    await saveCacheReading($, (await $.session.usage()).promptCache);

    await setPrecomputedSinceRequest($, false);

    if (isAwaitingCompactedSize) {
      await setCompactedSizes($, {
        contextTokens: tokens,
        writtenTokens: usage.cache_creation_input_tokens,
      });
      await setAwaitingCompactedSize($, false);
      await setRecentCompactedSizes($, await pushRecent($, RECENT_COMPACTED_SIZES_KEY, tokens));
    } else {
      await addCarried($, extraDollarsAt(tokens, usage.model, snapshot));
    }

    const { savingFromTokens } = tracking;

    if (savingFromTokens !== null && price !== undefined) {
      const priceThere = findPrice(usage.model, savingFromTokens, options.extraPrices.prices);
      const isCold = isAwaitingCompactedSize && isReturnCold(tracking, await $.clock.now());
      const written = isAwaitingCompactedSize
        ? writeDollars(usage.cache_creation_input_tokens, price, lifetime)
        : 0;
      let avoided = 0;

      if (priceThere !== undefined) {
        avoided = isCold
          ? writeDollars(savingFromTokens, priceThere, lifetime)
          : Math.max(0, readDollars(savingFromTokens, priceThere) - readDollars(tokens, price));
      }

      await changeTracking($, (kept) => addAvoided(addCompactionDollars(kept, written), avoided));
    }

    return response;
  });
}
