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
    isPrecomputedSinceRequest: false,
    recentCompactedSizes: [],
    promptLog: [],
    runningTurn: {
      text: "",
      requests: 0,
      dollars: 0,
    },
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
    ...change,
  };
};
