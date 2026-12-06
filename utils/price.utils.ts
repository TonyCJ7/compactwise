import type { ModelUsage } from "claude-code";

import {
  LARGE_PROMPT_ABOVE_TOKENS,
  LARGE_PROMPT_PRICES_PER_MILLION,
  MODEL_PRICES_PER_MILLION,
  TOKENS_PER_MILLION,
  WRITE_MULTIPLIERS,
} from "../constants/price.constants";
import type { MayBeUndefined } from "../types/common.types";
import type { CacheLifetime, CostParts, ExtraPrices, MayBeNull, ModelPrice, PriceTable } from "../types/state.types";

const ENTRY_SEPARATOR = /[,\n]/;
const PRICE_ENTRY = /^([^\s=]+)\s*=\s*(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/;
// A digit or `-3` after a name is another version; `-` and three or more digits (`-20251001`) is a dated snapshot.
const FURTHER_VERSION = /^(?:\d|-\d{1,2}(?!\d))/;

export const readExtraPrices = (written: unknown): ExtraPrices => {
  const extra: ExtraPrices = {
    prices: {},
    unread: [],
  };

  if (typeof written !== "string") {
    return extra;
  }

  const entries = written
    .split(ENTRY_SEPARATOR)
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "");

  for (const entry of entries) {
    const [, model, input, output, cacheRead] = PRICE_ENTRY.exec(entry) ?? [];

    if (model === undefined) {
      extra.unread.push(entry);
    } else {
      extra.prices[model] = {
        input: Number(input),
        output: Number(output),
        cacheRead: Number(cacheRead),
      };
    }
  }

  return extra;
};

export const findPrice = (
  model: MayBeNull<string>,
  promptTokens: number,
  extra: PriceTable,
): MayBeUndefined<ModelPrice> => {
  if (model === null) {
    return undefined;
  }

  const listPrices = promptTokens > LARGE_PROMPT_ABOVE_TOKENS
    ? { ...MODEL_PRICES_PER_MILLION, ...LARGE_PROMPT_PRICES_PER_MILLION }
    : MODEL_PRICES_PER_MILLION;
  const table: PriceTable = {
    ...listPrices,
    ...extra,
  };

  // The longest name wins, so `claude-opus-5-5` is not priced as `claude-opus-5`.
  const [id] = Object.keys(table)
    .filter((name) => {
      const at = model.indexOf(name);

      if (at === -1) {
        return false;
      }

      return !FURTHER_VERSION.test(model.slice(at + name.length));
    })
    .sort((first, second) => second.length - first.length);

  if (id === undefined) {
    return undefined;
  }

  return table[id];
};

export const promptTokensOf = (usage: ModelUsage): number => {
  return usage.input_tokens + usage.cache_read_input_tokens + usage.cache_creation_input_tokens;
};

export const readDollars = (tokens: number, price: ModelPrice): number => {
  return (tokens * price.cacheRead) / TOKENS_PER_MILLION;
};

export const writeDollars = (tokens: number, price: ModelPrice, lifetime: CacheLifetime): number => {
  return (tokens * price.input * WRITE_MULTIPLIERS[lifetime]) / TOKENS_PER_MILLION;
};

export const usageParts = (usage: ModelUsage, price: ModelPrice, lifetime: CacheLifetime): CostParts => {
  return {
    cacheRead: readDollars(usage.cache_read_input_tokens, price),
    cacheWrite: writeDollars(usage.cache_creation_input_tokens, price, lifetime),
    output: (usage.output_tokens * price.output) / TOKENS_PER_MILLION,
    input: (usage.input_tokens * price.input) / TOKENS_PER_MILLION,
  };
};

export const partsDollars = (parts: CostParts): number => {
  return parts.input + parts.cacheRead + parts.cacheWrite + parts.output;
};

export const usageDollars = (usage: ModelUsage, price: ModelPrice, lifetime: CacheLifetime): number => {
  return partsDollars(usageParts(usage, price, lifetime));
};

export const addParts = (first: MayBeNull<CostParts>, second: MayBeNull<CostParts>): MayBeNull<CostParts> => {
  if (first === null || second === null) {
    return null;
  }

  return {
    cacheRead: first.cacheRead + second.cacheRead,
    cacheWrite: first.cacheWrite + second.cacheWrite,
    output: first.output + second.output,
    input: first.input + second.input,
  };
};
