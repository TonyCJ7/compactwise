import { CHECK_STATUSES, EMPTY_TRACKING } from "../constants/check.constants";
import { CACHE_LIFETIMES } from "../constants/price.constants";
import { EMPTY_TURN } from "../constants/prompt.constants";
import type { Snapshot } from "../types/snapshot.types";
import { FAKE_SESSION } from "./chat.test.utils";

export const snapshotAt = (tokens: number, change: Partial<Snapshot> = {}): Snapshot => {
  return {
    context: {
      tokens,
      window: FAKE_SESSION.window,
      isEstimated: false,
      autoCompact: null,
    },
    model: "claude-fable-5-2",
    fixedPartTokens: null,
    cache: null,
    isCacheMeasured: true,
    now: 0,
    isTurnRunning: false,
    compactedSizes: null,
    isAwaitingCompactedSize: false,
    carriedDollars: 0,
    isCompacting: false,
    ownCompactCacheExpiresAt: null,
    isPrecomputedSinceRequest: false,
    recentCompactedSizes: [],
    promptLog: [],
    runningTurn: EMPTY_TURN,
    recentRequestCounts: [],
    options: {
      extraPrices: {
        prices: {},
        unread: [],
      },
      keepsPromptText: true,
    },
    settings: {
      mode: null,
      isIdleCompactOn: false,
    },
    isQuestionShown: false,
    checkStatus: CHECK_STATUSES.IDLE,
    heldPrompts: [],
    tracking: EMPTY_TRACKING,
    ...change,
  };
};

export const budgetedChatAt = (change: Partial<Snapshot> = {}): Snapshot => {
  return snapshotAt(400000, {
    cache: {
      lifetime: CACHE_LIFETIMES.ONE_HOUR,
      expiresAt: null,
      isWarm: true,
    },
    compactedSizes: {
      contextTokens: 100000,
      writtenTokens: 75000,
    },
    carriedDollars: 0.6,
    recentRequestCounts: [18, 18, 18, 18, 18],
    ...change,
  });
};
