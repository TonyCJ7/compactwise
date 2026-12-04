import type { EngineInterface, PluginOptions } from "claude-code";

import { setCache, setFixedPartTokens, setModel, setNow, updateContext } from "../state/chat.state";
import { setOptions } from "../state/setting.state";
import type { ModOptions } from "../types/state.types";
import { fixedPartOf } from "./budget.utils";
import { toCacheReading } from "./cache.utils";
import { readExtraPrices } from "./price.utils";

export const toModOptions = (options: PluginOptions): ModOptions => {
  return {
    extraPrices: readExtraPrices(options.prices),
    keepsPromptText: options.keepPromptText !== false,
  };
};

export async function startChat($: EngineInterface, modOptions: ModOptions): Promise<void> {
  const { context, promptCache } = await $.session.usage({ breakdown: "summary" });
  const tokens = context.tokens ?? context.breakdown?.totalTokens;

  await setOptions($, modOptions);
  await updateContext($, { window: context.window });

  if (tokens !== undefined) {
    await updateContext($, { tokens });
  }

  await setFixedPartTokens($, fixedPartOf(context.breakdown));
  await setModel($, await $.session.model());
  await setCache($, toCacheReading(promptCache));
  await setNow($, await $.clock.now());
}
