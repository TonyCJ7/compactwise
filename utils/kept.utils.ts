import type { MayBeUndefined, UnknownRecord } from "../types/common.types";
import type { CompactedSizes, MayBeNull, PromptRecord } from "../types/state.types";

const isRecord = (value: unknown): value is UnknownRecord => {
  return typeof value === "object" && value !== null && !Array.isArray(value);
};

const isRequestCount = (value: unknown): value is number => {
  return typeof value === "number" && Number.isInteger(value) && value >= 1;
};

const isZeroOrMore = (value: unknown): value is number => {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
};

const toPrompt = (kept: unknown): MayBeUndefined<PromptRecord> => {
  if (!isRecord(kept) || typeof kept.text !== "string") {
    return undefined;
  }

  if (!isRequestCount(kept.requests) || !isZeroOrMore(kept.dollars)) {
    return undefined;
  }

  return {
    text: kept.text,
    requests: kept.requests,
    dollars: kept.dollars,
  };
};

export const toPrompts = (kept: unknown): PromptRecord[] => {
  if (!Array.isArray(kept)) {
    return [];
  }

  return kept
    .map(toPrompt)
    .filter((prompt): prompt is PromptRecord => prompt !== undefined);
};

export const toCompactedSizes = (kept: unknown): MayBeNull<CompactedSizes> => {
  if (!isRecord(kept) || !isZeroOrMore(kept.contextTokens) || !isZeroOrMore(kept.writtenTokens)) {
    return null;
  }

  return {
    contextTokens: kept.contextTokens,
    writtenTokens: kept.writtenTokens,
  };
};
