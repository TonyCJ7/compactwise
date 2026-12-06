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

export type BudgetStateKey =
  | "compactedSizes"
  | "isAwaitingCompactedSize"
  | "carriedDollars"
  | "isCompacting"
  | "ownCompactCacheExpiresAt"
  | "isPrecomputedSinceRequest"
  | "recentCompactedSizes";

export type BudgetState = Pick<Snapshot, BudgetStateKey>;

export type PromptState = Pick<Snapshot, "promptLog" | "runningTurn" | "recentRequestCounts">;

export type SettingState = Pick<Snapshot, "options" | "settings" | "isQuestionShown">;

export type CheckState = Pick<Snapshot, "checkStatus" | "heldPrompts" | "tracking">;
