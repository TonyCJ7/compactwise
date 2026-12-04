import { atom, read, update } from "claude-code";
import type { EngineInterface } from "claude-code";

import type { BudgetState } from "../types/snapshot.types";
import type { CompactedSizes, MayBeNull } from "../types/state.types";
import { toCompactedSizes } from "../utils/kept.utils";

const compactedSizes = atom({ plugin: "compactwise", key: "compactedSizes" } as const, null);
const isAwaitingCompactedSize = atom({ plugin: "compactwise", key: "isAwaitingCompactedSize" } as const, false);

export async function readBudgetState($: EngineInterface): Promise<BudgetState> {
  return {
    compactedSizes: toCompactedSizes(await read($, compactedSizes)),
    isAwaitingCompactedSize: (await read($, isAwaitingCompactedSize)) === true,
  };
}

export async function setCompactedSizes($: EngineInterface, sizes: MayBeNull<CompactedSizes>): Promise<void> {
  await update($, compactedSizes, () => sizes, { lasts: "transcript" });
}

export async function setAwaitingCompactedSize($: EngineInterface, isAwaiting: boolean): Promise<void> {
  await update($, isAwaitingCompactedSize, () => isAwaiting, { lasts: "transcript" });
}
