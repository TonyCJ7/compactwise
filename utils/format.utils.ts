import { AGE_IN_DAYS_FROM_MS, DAY_MS, HOUR_MS, MINUTE_MS, SECOND_MS } from "../constants/cache.constants";
import { PROMPT_PREVIEW_CHARACTERS, SMALLEST_SHOWN_DOLLARS } from "../constants/view.constants";

// Every block a host puts before the typed text has an underscore; the engine's own turns have a hyphen and stay.
const LEADING_HOST_BLOCKS = /^(?:\s*<([a-z]+(?:_[a-z]+)+)>[\s\S]*?<\/\1>)+/;
const TOKEN_FORMAT = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumSignificantDigits: 3,
});
const CHARACTER_SEGMENTER = new Intl.Segmenter("en", {
  granularity: "grapheme",
});

export const typedTextOf = (text: string): string => {
  return text.replace(LEADING_HOST_BLOCKS, "").trim();
};

export const formatTokens = (tokens: number): string => {
  return TOKEN_FORMAT.format(tokens);
};

export const formatDollars = (dollars: number): string => {
  if (dollars > 0 && dollars < SMALLEST_SHOWN_DOLLARS) {
    return `under $${SMALLEST_SHOWN_DOLLARS}`;
  }

  return `$${dollars.toFixed(2)}`;
};

export const formatSignedDollars = (dollars: number): string => {
  if (Math.abs(dollars) < SMALLEST_SHOWN_DOLLARS) {
    return "$0.00";
  }

  return dollars < 0
    ? `-${formatDollars(-dollars)}`
    : formatDollars(dollars);
};

export const formatSeconds = (ms: number): string => {
  return `${(ms / SECOND_MS).toFixed(1)} s`;
};

const wholeMinutesOf = (ms: number): number => {
  return Math.max(1, Math.round(ms / MINUTE_MS));
};

export const formatMinutes = (ms: number): string => {
  return `${wholeMinutesOf(ms)} min`;
};

export const formatShortMinutes = (ms: number): string => {
  return `${wholeMinutesOf(ms)}m`;
};

const wholeUnitsDownOf = (ms: number, unitMs: number): number => {
  return Math.max(1, Math.floor(ms / unitMs));
};

export const formatAge = (ms: number): string => {
  if (ms < HOUR_MS) {
    return `${wholeUnitsDownOf(ms, MINUTE_MS)} min`;
  }

  if (ms < AGE_IN_DAYS_FROM_MS) {
    return `${wholeUnitsDownOf(ms, HOUR_MS)} h`;
  }

  return `${wholeUnitsDownOf(ms, DAY_MS)} days`;
};

export const requestsWordOf = (count: number): string => {
  return count === 1
    ? "request"
    : "requests";
};

export const formatRequests = (count: number): string => {
  return `${count} ${requestsWordOf(count)}`;
};

export const formatCompactions = (count: number): string => {
  return count === 1
    ? "1 compaction"
    : `${count} compactions`;
};

export const percentOf = (tokens: number, window: number): number => {
  if (window <= 0) {
    return 0;
  }

  return Math.round((tokens / window) * 100);
};

export const previewOf = (text: string): string => {
  const characters = Array.from(CHARACTER_SEGMENTER.segment(text.replace(/\s+/g, " ").trim()), (part) => part.segment);

  return characters.slice(0, PROMPT_PREVIEW_CHARACTERS).join("");
};
