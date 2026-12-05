import type { SessionPromptCache } from "claude-code";
import type { MockClock } from "claude-code/testing";

import type { UnknownRecord } from "./common.types";

export type WrittenValue = {
  value: unknown;
  hasLasts: boolean;
};

export type FakeChat = {
  model: string;
  tokens: number;
  estimatedTokens?: number;
  autoCompactAt?: number;
  usageReads?: number;
  promptCache?: SessionPromptCache;
  writtenTokens?: number;
  isCompactSkipped?: boolean;
  isCompactMissing?: boolean;
  compactMs?: number;
  compactInstructions?: string[];
  now?: number;
  clock?: MockClock;
  store?: UnknownRecord;
  keptBefore: UnknownRecord;
  kept: Record<string, WrittenValue>;
};
