import type { PluginState } from "claude-code";

export type Snapshot = PluginState["compactwise"];

export type ChatStateKey =
  | "context"
  | "model"
  | "fixedPartTokens"
  | "cache"
  | "isCacheMeasured"
  | "now"
  | "isTurnRunning";

export type ChatState = Pick<Snapshot, ChatStateKey>;

export type BudgetState = Pick<Snapshot, "compactedSizes" | "isAwaitingCompactedSize" | "carriedDollars">;

export type PromptState = Pick<Snapshot, "promptLog" | "runningTurn" | "recentRequestCounts">;

export type SettingState = Pick<Snapshot, "options">;
