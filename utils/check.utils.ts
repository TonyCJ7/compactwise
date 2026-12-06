import type { EngineInterface, ModelCompleteRequest, ModelCompleteResult, PromptSubmitInput } from "claude-code";

import { CHECK_DECISIONS, CONFIDENCE_BAR, HABIT_EXAMPLES_KEPT, HABIT_LARGEST_KEPT } from "../constants/check.constants";
import { changeTracking } from "../state/check.state";
import type { BreakVerdict, CheckDecision, CheckDecisionInput, Habits, SettledCall } from "../types/check.types";
import type { UnknownRecord } from "../types/common.types";
import type { Snapshot } from "../types/snapshot.types";
import type { CheckRecord, MayBeNull } from "../types/state.types";
import { largePromptSize, readBudget } from "./budget.utils";
import { lifetimeOf } from "./cache.utils";
import { breakRequest, buildDigest, estimateRequest } from "./digest.utils";
import { typedTextOf } from "./format.utils";
import { isRecord, isRequestCount } from "./kept.utils";
import { findPrice, promptTokensOf, usageDollars } from "./price.utils";
import { isAgentTurn } from "./prompt.utils";
import { addCheck, addCheckDollars, isEstimateSlow } from "./tracking.utils";

const MENTION_AT_WORD_START = /(^|\s)@\S/;
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;

const averageOf = (counts: number[]): MayBeNull<number> => {
  if (counts.length === 0) {
    return null;
  }

  const mean = counts.reduce((sum, count) => sum + count, 0) / counts.length;

  return Math.round(mean * 10) / 10;
};

export const habitsOf = ({ recentRequestCounts, promptLog, options }: Snapshot): Habits => {
  const typed = options.keepsPromptText
    ? promptLog.filter(({ text }) => text !== "" && !isAgentTurn(text))
    : [];
  const examples = typed.slice(-HABIT_EXAMPLES_KEPT);
  const olderNewestFirst = typed.slice(0, typed.length - examples.length).reverse();
  const largest = olderNewestFirst
    .sort((first, second) => second.requests - first.requests)
    .slice(0, HABIT_LARGEST_KEPT);

  return {
    averageRequests: averageOf(recentRequestCounts),
    largePromptSize: largePromptSize(recentRequestCounts),
    examples,
    largest,
  };
};

export const isTypedByPerson = (e: PromptSubmitInput): boolean => {
  const text = typedTextOf(e.text);

  return e.origin.kind === "composer"
    && e.command === undefined
    && e.isMeta !== true
    && (e.attachments ?? []).length === 0
    && text !== ""
    && !MENTION_AT_WORD_START.test(text);
};

const isChatFree = ({ isTurnRunning, isCompacting }: Snapshot): boolean => {
  return !isTurnRunning && !isCompacting;
};

export const shouldCheck = (snapshot: Snapshot, e: PromptSubmitInput): boolean => {
  if (!isTypedByPerson(e) || e.turnId !== undefined || !isChatFree(snapshot)) {
    return false;
  }

  const requestsLeft = readBudget(snapshot)?.requestsLeft ?? null;

  return requestsLeft !== null && requestsLeft <= largePromptSize(snapshot.recentRequestCounts);
};

const jsonObjectOf = (text: string): MayBeNull<UnknownRecord> => {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");

  if (start === -1 || end < start) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(text.slice(start, end + 1));

    return isRecord(parsed)
      ? parsed
      : null;
  } catch {
    return null;
  }
};

const numberOf = (value: unknown): MayBeNull<number> => {
  if (typeof value === "number") {
    return value;
  }

  if (typeof value === "string" && PLAIN_NUMBER.test(value.trim())) {
    return Number(value);
  }

  return null;
};

export const parseEstimate = (text: string): MayBeNull<number> => {
  const requests = numberOf(jsonObjectOf(text)?.requests);

  return isRequestCount(requests)
    ? requests
    : null;
};

export const parseBreak = (text: string): MayBeNull<BreakVerdict> => {
  const reply = jsonObjectOf(text);
  const confidence = numberOf(reply?.confidence);

  if (typeof reply?.break !== "boolean" || confidence === null || confidence < 0 || confidence > 1) {
    return null;
  }

  return {
    isBreak: reply.break,
    confidence,
  };
};

export const isCoveredByBudget = (estimate: MayBeNull<number>, requestsLeft: number): boolean => {
  return estimate !== null && estimate < requestsLeft;
};

export const decideAfterCheck = ({ requestsLeft, estimate, verdict }: CheckDecisionInput): CheckDecision => {
  if (isCoveredByBudget(estimate, requestsLeft)) {
    return CHECK_DECISIONS.SEND;
  }

  if (verdict !== null && verdict.isBreak && verdict.confidence >= CONFIDENCE_BAR) {
    return CHECK_DECISIONS.COMPACT;
  }

  return CHECK_DECISIONS.SEND;
};

async function completeOrNull(
  $: EngineInterface,
  request: ModelCompleteRequest,
  signal: AbortSignal,
): Promise<MayBeNull<ModelCompleteResult>> {
  try {
    return await $.model.complete(request, { signal });
  } catch {
    return null;
  }
}

async function completeTimed(
  $: EngineInterface,
  request: ModelCompleteRequest,
  signal: AbortSignal,
): Promise<SettledCall> {
  const result = await completeOrNull($, request, signal);

  return {
    result,
    settledAt: await $.clock.now(),
  };
}

const replyTextOf = (result: MayBeNull<ModelCompleteResult>): string => {
  return result !== null && result.isAnswered
    ? result.text
    : "";
};

const callDollarsOf = (result: MayBeNull<ModelCompleteResult>, { options, cache }: Snapshot): number => {
  if (result?.model === undefined) {
    return 0;
  }

  const price = findPrice(result.model, promptTokensOf(result.usage), options.extraPrices.prices);

  return price === undefined
    ? 0
    : usageDollars(result.usage, price, lifetimeOf(cache));
};

export async function runCheck(
  $: EngineInterface,
  snapshot: Snapshot,
  newPrompt: string,
  signal: AbortSignal,
): Promise<CheckDecision> {
  const waitStartedAt = await $.clock.now();
  const requestsLeft = readBudget(snapshot)?.requestsLeft ?? 0;
  const digest = buildDigest(await $.session.messages(), newPrompt);
  const callsStartedAt = await $.clock.now();
  const breakCall = completeOrNull($, breakRequest(digest), signal);
  const estimateCall = requestsLeft > 0 && !isEstimateSlow(snapshot.tracking.checks)
    ? completeTimed($, estimateRequest(digest, habitsOf(snapshot)), signal)
    : null;
  const settledEstimate = await estimateCall;
  const estimateResult = settledEstimate?.result ?? null;
  const estimate = parseEstimate(replyTextOf(estimateResult));
  const verdict = isCoveredByBudget(estimate, requestsLeft)
    ? null
    : parseBreak(replyTextOf(await breakCall));
  const record: CheckRecord = {
    waitMs: (await $.clock.now()) - waitStartedAt,
    estimateWaitMs: settledEstimate === null
      ? null
      : settledEstimate.settledAt - callsStartedAt,
    estimate,
    actualRequests: null,
  };

  await changeTracking($, (tracking) => addCheck(tracking, record));

  // The break check can answer after the decision; its cost is added then, and the prompt does not wait for it.
  void breakCall
    .then((breakResult) => {
      const dollars = callDollarsOf(estimateResult, snapshot) + callDollarsOf(breakResult, snapshot);

      return changeTracking($, (tracking) => addCheckDollars(tracking, dollars));
    })
    .catch(() => undefined);

  return decideAfterCheck({
    requestsLeft,
    estimate,
    verdict,
  });
}
