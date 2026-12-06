export type MayBeNull<T> = T | null;

// The engine refuses imports here, so these unions cannot be derived from their constant maps.
export type CacheLifetime = "5m" | "1h";

export type AutoCompactMode = "off" | "ask" | "auto";

export type CheckStatus = "idle" | "checking" | "asking" | "compacting";

export type AutoCompactReading = {
  atTokens: number;
  windowTokens: number;
};

export type ContextReading = {
  tokens: number;
  window: number;
  isEstimated: boolean;
  autoCompact: MayBeNull<AutoCompactReading>;
};

export type CacheReading = {
  lifetime: CacheLifetime;
  expiresAt: MayBeNull<number>;
  isWarm: boolean;
};

export type ModelPrice = {
  input: number;
  output: number;
  cacheRead: number;
};

export type PriceTable = Record<string, ModelPrice>;

export type ExtraPrices = {
  prices: PriceTable;
  unread: string[];
};

export type ModOptions = {
  extraPrices: ExtraPrices;
  keepsPromptText: boolean;
};

export type CostParts = {
  cacheRead: number;
  cacheWrite: number;
  output: number;
  input: number;
};

export type PromptRecord = {
  text: string;
  requests: number;
  dollars: number;
  parts: MayBeNull<CostParts>;
};

export type CompactedSizes = {
  contextTokens: number;
  writtenTokens: number;
};

export type ModSettings = {
  mode: MayBeNull<AutoCompactMode>;
  isIdleCompactOn: boolean;
};

export type CheckRecord = {
  waitMs: number;
  estimateWaitMs: MayBeNull<number>;
  estimate: MayBeNull<number>;
  actualRequests: MayBeNull<number>;
};

export type Tracking = {
  checks: CheckRecord[];
  checkCount: number;
  checkDollars: number;
  compactionCount: number;
  compactionDollars: number;
  avoidedDollars: number;
  savingFromTokens: MayBeNull<number>;
  savingCacheExpiresAt: MayBeNull<number>;
};

declare module "claude-code" {
  interface PluginState {
    compactwise: {
      context: ContextReading;
      model: MayBeNull<string>;
      fixedPartTokens: MayBeNull<number>;
      cache: MayBeNull<CacheReading>;
      isCacheMeasured: boolean;
      now: number;
      isTurnRunning: boolean;
      compactedSizes: MayBeNull<CompactedSizes>;
      isAwaitingCompactedSize: boolean;
      carriedDollars: number;
      isCompacting: boolean;
      ownCompactCacheExpiresAt: MayBeNull<number>;
      isPrecomputedSinceRequest: boolean;
      recentCompactedSizes: number[];
      promptLog: PromptRecord[];
      runningTurn: PromptRecord;
      recentRequestCounts: number[];
      options: ModOptions;
      settings: ModSettings;
      isQuestionShown: boolean;
      checkStatus: CheckStatus;
      heldPrompts: string[];
      tracking: Tracking;
    };
  }
}
