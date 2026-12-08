import type { EngineInterface, PluginOptions, SessionContextUsage, SessionPromptCache, Timer } from "claude-code";

import { RECENT_COMPACTED_SIZES_KEY, RECENT_REQUEST_COUNTS_KEY } from "../constants/store.constants";
import { SETTLE_MS } from "../constants/view.constants";
import {
  readChatState,
  setCache,
  setCacheMeasured,
  setFixedPartTokens,
  setModel,
  setNow,
  updateContext,
} from "../state/chat.state";
import { setRecentCompactedSizes } from "../state/budget.state";
import { setRecentRequestCounts } from "../state/prompt.state";
import { setOptions } from "../state/setting.state";
import type { MayBeUndefined } from "../types/common.types";
import type { ModOptions } from "../types/state.types";
import { fixedPartOf, toAutoCompactReading } from "./budget.utils";
import { toCacheReading } from "./cache.utils";
import { armIdleTimer } from "./idle.utils";
import { readExtraPrices } from "./price.utils";
import { refreshSettings } from "./setting.utils";
import { readRecentList } from "./store.utils";

// Never "full": it sends dozens of count requests and, with no network, can fail to return for minutes.
const QUICK_BREAKDOWN = { breakdown: "summary" } as const;

let settleTimer: MayBeUndefined<Timer>;

export const toModOptions = (options: PluginOptions): ModOptions => {
  return {
    extraPrices: readExtraPrices(options.prices),
    keepsPromptText: options.keepPromptText !== false,
  };
};

async function writeSize($: EngineInterface, context: SessionContextUsage): Promise<void> {
  const estimatedTokens = context.breakdown?.totalTokens;

  if (context.tokens !== undefined) {
    await updateContext($, {
      tokens: context.tokens,
      isEstimated: false,
    });
  } else if (estimatedTokens !== undefined) {
    await updateContext($, {
      tokens: estimatedTokens,
      isEstimated: true,
    });
  }

  await updateContext($, { autoCompact: toAutoCompactReading(context.breakdown) });
  await setFixedPartTokens($, fixedPartOf(context.breakdown));
}

export async function refreshAutoCompact($: EngineInterface): Promise<void> {
  const { context } = await $.session.usage(QUICK_BREAKDOWN);

  await updateContext($, { autoCompact: toAutoCompactReading(context.breakdown) });
}

export async function refreshEstimatedSize($: EngineInterface): Promise<void> {
  const { context } = await readChatState($);

  if (!context.isEstimated) {
    return;
  }

  const usage = await $.session.usage(QUICK_BREAKDOWN);

  await writeSize($, usage.context);
}

export async function saveCacheReading(
  $: EngineInterface,
  promptCache: MayBeUndefined<SessionPromptCache>,
): Promise<void> {
  await setCache($, toCacheReading(promptCache));
  await setCacheMeasured($, true);
  await setNow($, await $.clock.now());
  await armIdleTimer($);
}

export async function startChat($: EngineInterface, modOptions: ModOptions): Promise<void> {
  const { context, promptCache } = await $.session.usage(QUICK_BREAKDOWN);

  await setOptions($, modOptions);
  await refreshSettings($);
  await setRecentRequestCounts($, await readRecentList($, RECENT_REQUEST_COUNTS_KEY));
  await setRecentCompactedSizes($, await readRecentList($, RECENT_COMPACTED_SIZES_KEY));
  await updateContext($, { window: context.window });
  await writeSize($, context);
  await setModel($, await $.session.model());
  await setCacheMeasured($, promptCache !== undefined);

  if (promptCache !== undefined) {
    await setCache($, toCacheReading(promptCache));
  }

  await setNow($, await $.clock.now());

  settleTimer?.cancel();
  settleTimer = $.clock.after(SETTLE_MS, async () => {
    await refreshEstimatedSize($);
  });

  await armIdleTimer($);
}
