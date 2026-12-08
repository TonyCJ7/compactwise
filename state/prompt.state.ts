import { atom, read, update } from "claude-code";
import type { EngineInterface } from "claude-code";

import { EMPTY_TURN } from "../constants/prompt.constants";
import type { PromptState } from "../types/snapshot.types";
import type { CostParts, PromptRecord } from "../types/state.types";
import { toPrompts, toTurn } from "../utils/kept.utils";
import { addParts, partsDollars } from "../utils/price.utils";

const promptLog = atom({ plugin: "compactwise", key: "promptLog" } as const, []);
const runningTurn = atom({ plugin: "compactwise", key: "runningTurn" } as const, EMPTY_TURN);
const recentRequestCounts = atom({ plugin: "compactwise", key: "recentRequestCounts" } as const, []);

export async function readPromptState($: EngineInterface): Promise<PromptState> {
  return {
    promptLog: toPrompts(await read($, promptLog)),
    runningTurn: toTurn(await read($, runningTurn)),
    recentRequestCounts: await read($, recentRequestCounts),
  };
}

export async function startRunningTurn($: EngineInterface, text: string): Promise<void> {
  await update($, runningTurn, () => ({ ...EMPTY_TURN, text }));
}

export async function clearRunningTurn($: EngineInterface): Promise<void> {
  await update($, runningTurn, () => EMPTY_TURN);
}

export async function addRequestToRunningTurn($: EngineInterface, parts: CostParts): Promise<void> {
  await update($, runningTurn, (kept) => {
    const turn = toTurn(kept);

    return {
      text: turn.text,
      requests: turn.requests + 1,
      dollars: turn.dollars + partsDollars(parts),
      parts: addParts(turn.parts, parts),
    };
  });
}

export async function setPromptLog($: EngineInterface, prompts: PromptRecord[]): Promise<void> {
  await update($, promptLog, () => prompts, { lasts: "transcript" });
}

export async function setRecentRequestCounts($: EngineInterface, counts: number[]): Promise<void> {
  await update($, recentRequestCounts, () => counts);
}
