import type { EngineInterface, SessionCompacted, SessionCompactResult } from "claude-code";

import {
  ALREADY_COMPACTING_REASON,
  COMPACT_COMMAND,
  COMPACT_FINISHED_TEXT,
  COMPACT_INSTRUCTIONS,
  COMPACT_KINDS,
  COMPACT_STARTED_TEXT,
  COMPACT_STATUSES,
  COMPACT_TOAST_PREFIXES,
  HEADLESS_REFUSAL,
  NEXT_PROMPT_HEADING,
  TURN_RUNNING_REASON,
} from "../constants/compact.constants";
import {
  claimCompacting,
  clearCompacting,
  setAwaitingCompactedSize,
  setCarried,
  setOwnCompactCacheExpiresAt,
} from "../state/budget.state";
import { readChatState, updateContext } from "../state/chat.state";
import { changeTracking, readCheckState } from "../state/check.state";
import { clearRunningTurn, setPromptLog } from "../state/prompt.state";
import type { MayBeUndefined } from "../types/common.types";
import type { CompactKind, CompactOutcome, CompactStatus } from "../types/compact.types";
import type { Snapshot } from "../types/snapshot.types";
import type { MayBeNull } from "../types/state.types";
import { summaryDollarsOf } from "./budget.utils";
import { lifetimeOf } from "./cache.utils";
import { findPrice, usageDollars } from "./price.utils";
import { readSnapshot } from "./snapshot.utils";
import { addCompaction, savingExpiryOf } from "./tracking.utils";

const SENTENCE_END = ".";

export async function afterCompact($: EngineInterface, tokensAfter: MayBeUndefined<number>): Promise<void> {
  await setPromptLog($, []);

  const { isTurnRunning } = await readChatState($);

  // A compact inside a turn keeps the requests that turn has made, so its row still counts them.
  if (!isTurnRunning) {
    await clearRunningTurn($);
  }

  await setAwaitingCompactedSize($, true);
  await setCarried($, 0);
  await updateContext($, { isEstimated: true });

  if (tokensAfter !== undefined) {
    await updateContext($, { tokens: tokensAfter });
  }
}

const compactionDollarsOf = ({ usage }: SessionCompacted, sizeBefore: number, snapshot: Snapshot): number => {
  const price = findPrice(snapshot.model, sizeBefore, snapshot.options.extraPrices.prices);

  if (price === undefined) {
    return 0;
  }

  return usage === undefined
    ? summaryDollarsOf(sizeBefore, price)
    : usageDollars(usage, price, lifetimeOf(snapshot.cache));
};

// Runs before `afterCompact`, which writes the size after over the size before that this reads.
export async function trackOwnCompact($: EngineInterface, result: SessionCompacted): Promise<void> {
  const snapshot = await readSnapshot($);
  const sizeBefore = result.tokensBefore ?? snapshot.context.tokens;
  const dollars = compactionDollarsOf(result, sizeBefore, snapshot);
  const cacheExpiresAt = snapshot.ownCompactCacheExpiresAt;

  await changeTracking($, (tracking) => addCompaction(tracking, dollars, sizeBefore, cacheExpiresAt));
}

const errorTextOf = (error: unknown): MayBeUndefined<string> => {
  if (typeof error !== "object" || error === null || !("message" in error) || typeof error.message !== "string") {
    return undefined;
  }

  return error.message;
};

export const isHeadlessRefusal = (error: unknown): boolean => {
  return HEADLESS_REFUSAL.test(errorTextOf(error) ?? "");
};

export const instructionsFor = (kind: CompactKind, nextPrompt?: string): string => {
  const instructions = COMPACT_INSTRUCTIONS[kind];

  if (kind !== COMPACT_KINDS.BEFORE_PROMPT || nextPrompt === undefined) {
    return instructions;
  }

  return `${instructions}\n\n${NEXT_PROMPT_HEADING}\n${nextPrompt}`;
};

const endedOutcome = (status: CompactStatus, reason: MayBeNull<string>): CompactOutcome => {
  return {
    status,
    reason,
    tokensBefore: null,
    tokensAfter: null,
    usage: null,
  };
};

const failedOutcome = (error: unknown): CompactOutcome => {
  return endedOutcome(COMPACT_STATUSES.FAILED, errorTextOf(error) ?? String(error));
};

async function runCompactCommand($: EngineInterface, instructions: string): Promise<CompactOutcome> {
  try {
    await $.command.run({ command: COMPACT_COMMAND, args: instructions });

    return endedOutcome(COMPACT_STATUSES.DONE, null);
  } catch (error) {
    return failedOutcome(error);
  }
}

// Where the session is headless (the VS Code extension), only the /compact command compacts.
export async function runCompact($: EngineInterface, instructions: string): Promise<CompactOutcome> {
  let result: SessionCompactResult;

  try {
    result = await $.session.compact({ instructions });
  } catch (error) {
    if (isHeadlessRefusal(error)) {
      return runCompactCommand($, instructions);
    }

    return failedOutcome(error);
  }

  if (result.skip !== undefined) {
    return endedOutcome(COMPACT_STATUSES.SKIPPED, result.skip);
  }

  await trackOwnCompact($, result);
  await afterCompact($, result.tokensAfter);

  return {
    status: COMPACT_STATUSES.DONE,
    reason: null,
    tokensBefore: result.tokensBefore ?? null,
    tokensAfter: result.tokensAfter ?? null,
    usage: result.usage ?? null,
  };
}

async function compactionCountOf($: EngineInterface): Promise<number> {
  const { tracking } = await readCheckState($);

  return tracking.compactionCount;
}

export async function runModCompact(
  $: EngineInterface,
  kind: CompactKind,
  nextPrompt?: string,
): Promise<CompactOutcome> {
  const { isTurnRunning } = await readChatState($);

  if (isTurnRunning) {
    return endedOutcome(COMPACT_STATUSES.FAILED, TURN_RUNNING_REASON);
  }

  if (!(await claimCompacting($))) {
    return endedOutcome(COMPACT_STATUSES.FAILED, ALREADY_COMPACTING_REASON);
  }

  try {
    $.ui.log(COMPACT_STARTED_TEXT);

    const { cache } = await readChatState($);

    await setOwnCompactCacheExpiresAt($, savingExpiryOf(kind, cache, await $.clock.now()));

    const countBefore = await compactionCountOf($);
    const outcome = await runCompact($, instructionsFor(kind, nextPrompt));

    // The /compact fallback reports done whenever the command returns; only a counted compact shows it compacted.
    if (await compactionCountOf($) > countBefore) {
      $.ui.log(COMPACT_FINISHED_TEXT);
    }

    return outcome;
  } finally {
    await clearCompacting($);
  }
}

export const compactToastOf = ({ status, reason }: CompactOutcome): MayBeNull<string> => {
  if (status === COMPACT_STATUSES.DONE || reason === null) {
    return null;
  }

  const sentence = reason.endsWith(SENTENCE_END)
    ? reason
    : `${reason}${SENTENCE_END}`;

  return `${COMPACT_TOAST_PREFIXES[status]}${sentence}`;
};

export async function compactNow($: EngineInterface): Promise<void> {
  const toast = compactToastOf(await runModCompact($, COMPACT_KINDS.NOW));

  if (toast !== null) {
    $.ui.toast(toast);
  }
}
