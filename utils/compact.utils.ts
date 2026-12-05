import type { EngineInterface } from "claude-code";

import { setAwaitingCompactedSize, setCarried } from "../state/budget.state";
import { updateContext } from "../state/chat.state";
import { setPromptLog } from "../state/prompt.state";
import type { MayBeUndefined } from "../types/common.types";

export async function afterCompact($: EngineInterface, tokensAfter: MayBeUndefined<number>): Promise<void> {
  await setPromptLog($, []);
  await setAwaitingCompactedSize($, true);
  await setCarried($, 0);
  await updateContext($, { isEstimated: true });

  if (tokensAfter !== undefined) {
    await updateContext($, { tokens: tokensAfter });
  }
}
