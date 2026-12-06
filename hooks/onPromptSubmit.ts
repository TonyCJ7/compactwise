import type { On } from "claude-code";

import { CHECK_DECISIONS, CHECK_STATUSES, REMOTE_CANCEL } from "../constants/check.constants";
import { AUTO_COMPACT_MODES } from "../constants/store.constants";
import { setCheckStatus } from "../state/check.state";
import { setQuestionShown } from "../state/setting.state";
import type { CheckDecision, CheckRelease } from "../types/check.types";
import type { MayBeUndefined } from "../types/common.types";
import type { Snapshot } from "../types/snapshot.types";
import { runCheck, shouldCheck } from "../utils/check.utils";
import { typedTextOf } from "../utils/format.utils";
import { dropReasonBehindHeld, holdForCompact } from "../utils/held.utils";
import { refreshSettings } from "../utils/setting.utils";
import { readSnapshot } from "../utils/snapshot.utils";

let releaseCheck: MayBeUndefined<CheckRelease>;
let checkSettled: Promise<void> = Promise.resolve();

const isPromptWaiting = ({ checkStatus, heldPrompts }: Snapshot): boolean => {
  return checkStatus === CHECK_STATUSES.CHECKING
    ? releaseCheck !== undefined
    : heldPrompts.length > 0;
};

const armRelease = (): Promise<CheckDecision> => {
  return new Promise((resolve) => {
    releaseCheck = () => resolve(CHECK_DECISIONS.SEND);
  });
};

export function onPromptSubmit(on: On): void {
  on("prompt.submit", async ($, e, next) => {
    const snapshot = await readSnapshot($);
    const isIdle = snapshot.checkStatus === CHECK_STATUSES.IDLE;

    if (!isIdle && e.origin.kind !== "composer") {
      return next(e);
    }

    if (!isIdle && isPromptWaiting(snapshot)) {
      if (snapshot.checkStatus === CHECK_STATUSES.CHECKING) {
        releaseCheck?.();
        await checkSettled;
      }

      const dropReason = await dropReasonBehindHeld($, e);

      return dropReason === null
        ? next(e)
        : { drop: dropReason };
    }

    if (!isIdle) {
      await setCheckStatus($, CHECK_STATUSES.IDLE);
    }

    if (!shouldCheck(snapshot, e)) {
      return next(e);
    }

    const { mode } = await refreshSettings($);

    if (mode === null) {
      await setQuestionShown($, true);

      return next(e);
    }

    if (mode === AUTO_COMPACT_MODES.OFF) {
      return next(e);
    }

    let settleCheck: CheckRelease = () => undefined;

    checkSettled = new Promise((resolve) => {
      settleCheck = resolve;
    });

    try {
      const released = armRelease();

      await setCheckStatus($, CHECK_STATUSES.CHECKING);

      const decision = await Promise.race([runCheck($, snapshot, e.text, next.signal), released]);

      if (decision === CHECK_DECISIONS.COMPACT && !next.signal.aborted) {
        return { drop: await holdForCompact($, e.text, mode) };
      }

      await setCheckStatus($, CHECK_STATUSES.IDLE);

      return await next(e);
    } finally {
      releaseCheck = undefined;
      settleCheck();
    }
  }).catch(async ($, e, next) => {
    await setCheckStatus($, CHECK_STATUSES.IDLE);

    if (next.error.message?.includes(REMOTE_CANCEL) === true) {
      await $.prompt.fill({ text: typedTextOf(e.text) });
    }

    return next(e);
  });
}
