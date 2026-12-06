import { atom, read, update } from "claude-code";
import type { EngineInterface } from "claude-code";

import { CHECK_STATUSES } from "../constants/check.constants";
import type { CheckState } from "../types/snapshot.types";
import type { CheckStatus } from "../types/state.types";

const checkStatus = atom({ plugin: "compactwise", key: "checkStatus" } as const, CHECK_STATUSES.IDLE);
const heldPrompts = atom({ plugin: "compactwise", key: "heldPrompts" } as const, []);

export async function readCheckState($: EngineInterface): Promise<CheckState> {
  return {
    checkStatus: await read($, checkStatus),
    heldPrompts: await read($, heldPrompts),
  };
}

export async function setCheckStatus($: EngineInterface, value: CheckStatus): Promise<void> {
  await update($, checkStatus, () => value);
}

// The check and the set run in one update callback, so two presses cannot both claim the status.
export async function claimCheckStatus($: EngineInterface, from: CheckStatus, to: CheckStatus): Promise<boolean> {
  let isClaimed = false;

  await update($, checkStatus, (status) => {
    isClaimed = status === from;

    return isClaimed
      ? to
      : status;
  });

  return isClaimed;
}

export async function holdPrompt($: EngineInterface, text: string): Promise<void> {
  await update($, heldPrompts, (held) => [...held, text]);
}

// The read and the emptying run in one update callback, so no two callers get the same prompt.
export async function takeHeldPrompts($: EngineInterface): Promise<string[]> {
  let taken: string[] = [];

  await update($, heldPrompts, (held) => {
    taken = held;

    return [];
  });

  return taken;
}
