import type { EngineInterface, PromptSubmitInput, Timer } from "claude-code";

import { CHECK_STATUSES, COMPACT_DEFER_MS, DIGEST_CUTS, DROP_REASONS } from "../constants/check.constants";
import { COMPACT_KINDS } from "../constants/compact.constants";
import { AUTO_COMPACT_MODES } from "../constants/store.constants";
import { PROMPT_SENT_AS_IS_TEXT } from "../constants/view.constants";
import { holdPrompt, readCheckState, setCheckStatus, takeHeldPrompts } from "../state/check.state";
import type { MayBeUndefined } from "../types/common.types";
import type { AutoCompactMode, MayBeNull } from "../types/state.types";
import { isTypedByPerson } from "./check.utils";
import { compactToastOf, runModCompact } from "./compact.utils";
import { firstCharacters } from "./digest.utils";
import { typedTextOf } from "./format.utils";

let heldTimer: MayBeUndefined<Timer>;

export async function sendHeld($: EngineInterface): Promise<void> {
  const held = await takeHeldPrompts($);

  await setCheckStatus($, CHECK_STATUSES.IDLE);

  for (const text of held) {
    await $.prompt.submit({ text, asUser: true });
  }
}

export function sendHeldSoon($: EngineInterface): void {
  heldTimer?.cancel();
  heldTimer = $.clock.after(COMPACT_DEFER_MS, () => sendHeld($));
}

export async function compactThenSend($: EngineInterface): Promise<void> {
  const [firstHeld] = (await readCheckState($)).heldPrompts;

  if (firstHeld === undefined) {
    await setCheckStatus($, CHECK_STATUSES.IDLE);

    return;
  }

  try {
    const nextPrompt = firstCharacters(typedTextOf(firstHeld), DIGEST_CUTS.PROMPT_START);
    const toast = compactToastOf(await runModCompact($, COMPACT_KINDS.BEFORE_PROMPT, nextPrompt));

    if (toast !== null) {
      $.ui.toast(`${toast} ${PROMPT_SENT_AS_IS_TEXT}`);
    }
  } finally {
    await sendHeld($);
  }
}

export async function dropReasonBehindHeld($: EngineInterface, e: PromptSubmitInput): Promise<MayBeNull<string>> {
  const { checkStatus } = await readCheckState($);

  if (!isTypedByPerson(e)) {
    return null;
  }

  if (checkStatus === CHECK_STATUSES.ASKING) {
    await holdPrompt($, e.text);
    sendHeldSoon($);

    return DROP_REASONS.BEHIND_HELD;
  }

  if (checkStatus !== CHECK_STATUSES.COMPACTING) {
    return null;
  }

  await holdPrompt($, e.text);

  return DROP_REASONS.COMPACTING;
}

export async function holdForCompact($: EngineInterface, text: string, mode: AutoCompactMode): Promise<string> {
  await holdPrompt($, text);

  if (mode === AUTO_COMPACT_MODES.ASK) {
    await setCheckStatus($, CHECK_STATUSES.ASKING);

    return DROP_REASONS.ASKING;
  }

  await setCheckStatus($, CHECK_STATUSES.COMPACTING);
  heldTimer?.cancel();
  heldTimer = $.clock.after(COMPACT_DEFER_MS, () => compactThenSend($));

  return DROP_REASONS.COMPACTING;
}
