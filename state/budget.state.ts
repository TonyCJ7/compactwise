import { atom, read, update } from "claude-code";
import type { EngineInterface } from "claude-code";

import type { BudgetState } from "../types/snapshot.types";
import type { CompactedSizes, MayBeNull } from "../types/state.types";
import { toCompactedSizes, toKeptDollars } from "../utils/kept.utils";

const compactedSizes = atom({ plugin: "compactwise", key: "compactedSizes" } as const, null);
const isAwaitingCompactedSize = atom({ plugin: "compactwise", key: "isAwaitingCompactedSize" } as const, false);
const carriedDollars = atom({ plugin: "compactwise", key: "carriedDollars" } as const, 0);
const isCompacting = atom({ plugin: "compactwise", key: "isCompacting" } as const, false);
const ownCompactCacheExpiresAt = atom({ plugin: "compactwise", key: "ownCompactCacheExpiresAt" } as const, null);
const isPrecomputedSinceRequest = atom({ plugin: "compactwise", key: "isPrecomputedSinceRequest" } as const, false);
const recentCompactedSizes = atom({ plugin: "compactwise", key: "recentCompactedSizes" } as const, []);

export async function readBudgetState($: EngineInterface): Promise<BudgetState> {
  return {
    compactedSizes: toCompactedSizes(await read($, compactedSizes)),
    isAwaitingCompactedSize: (await read($, isAwaitingCompactedSize)) === true,
    carriedDollars: toKeptDollars(await read($, carriedDollars)),
    isCompacting: await read($, isCompacting),
    ownCompactCacheExpiresAt: await read($, ownCompactCacheExpiresAt),
    isPrecomputedSinceRequest: await read($, isPrecomputedSinceRequest),
    recentCompactedSizes: await read($, recentCompactedSizes),
  };
}

export async function setCompactedSizes($: EngineInterface, sizes: MayBeNull<CompactedSizes>): Promise<void> {
  await update($, compactedSizes, () => sizes, { lasts: "transcript" });
}

export async function setAwaitingCompactedSize($: EngineInterface, isAwaiting: boolean): Promise<void> {
  await update($, isAwaitingCompactedSize, () => isAwaiting, { lasts: "transcript" });
}

export async function addCarried($: EngineInterface, dollars: number): Promise<void> {
  await update($, carriedDollars, (kept) => toKeptDollars(kept) + dollars, { lasts: "transcript" });
}

export async function setCarried($: EngineInterface, dollars: number): Promise<void> {
  await update($, carriedDollars, () => dollars, { lasts: "transcript" });
}

// The check and the set run in one update callback, so a second call cannot slip in between them.
export async function claimCompacting($: EngineInterface): Promise<boolean> {
  let isClaimed = false;

  await update($, isCompacting, (isRunning) => {
    isClaimed = !isRunning;

    return true;
  });

  return isClaimed;
}

export async function clearCompacting($: EngineInterface): Promise<void> {
  await update($, isCompacting, () => false);
}

export async function setOwnCompactCacheExpiresAt($: EngineInterface, value: MayBeNull<number>): Promise<void> {
  await update($, ownCompactCacheExpiresAt, () => value);
}

export async function setPrecomputedSinceRequest($: EngineInterface, isPrecomputed: boolean): Promise<void> {
  await update($, isPrecomputedSinceRequest, () => isPrecomputed);
}

export async function setRecentCompactedSizes($: EngineInterface, sizes: number[]): Promise<void> {
  await update($, recentCompactedSizes, () => sizes);
}
