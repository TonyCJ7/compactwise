export type MayBeNull<T> = T | null;

// The engine refuses imports here, so these unions cannot be derived from their constant maps.
export type CacheLifetime = "5m" | "1h";

export type ContextReading = {
  tokens: number;
  window: number;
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

declare module "claude-code" {
  interface PluginState {
    compactwise: {};
  }
}
