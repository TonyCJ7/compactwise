import type { EngineInterface, SessionCompactResult } from "claude-code";

import {
  ALREADY_COMPACTING_REASON,
  COMPACT_COMMAND,
  COMPACT_INSTRUCTIONS,
  COMPACT_KINDS,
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
} from "../state/budget.state";
import { readChatState, updateContext } from "../state/chat.state";
import { setPromptLog } from "../state/prompt.state";
import type { MayBeUndefined } from "../types/common.types";
import type { CompactKind, CompactOutcome, CompactStatus } from "../types/compact.types";
import type { MayBeNull } from "../types/state.types";

const SENTENCE_END = ".";

export async function afterCompact($: EngineInterface, tokensAfter: MayBeUndefined<number>): Promise<void> {
  await setPromptLog($, []);
  await setAwaitingCompactedSize($, true);
  await setCarried($, 0);
  await updateContext($, { isEstimated: true });

  if (tokensAfter !== undefined) {
    await updateContext($, { tokens: tokensAfter });
  }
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

  await afterCompact($, result.tokensAfter);

  return {
    status: COMPACT_STATUSES.DONE,
    reason: null,
    tokensBefore: result.tokensBefore ?? null,
    tokensAfter: result.tokensAfter ?? null,
    usage: result.usage ?? null,
  };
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
    return await runCompact($, instructionsFor(kind, nextPrompt));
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
