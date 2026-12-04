import type { UnknownRecord } from "./common.types";

export type WrittenValue = {
  value: unknown;
  hasLasts: boolean;
};

export type FakeChat = {
  model: string;
  tokens: number;
  writtenTokens?: number;
  isCompactSkipped?: boolean;
  keptBefore: UnknownRecord;
  kept: Record<string, WrittenValue>;
};
