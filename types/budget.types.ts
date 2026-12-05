import type { MayBeNull, ModelPrice } from "./state.types";

export type CompactForecast = {
  sizeAfterTokens: number;
  price: ModelPrice;
  priceAfter: ModelPrice;
};

export type Budget = {
  sizeAfterTokens: number;
  perRequestDollars: number;
  perRequestAfterDollars: number;
  extraPerRequestDollars: number;
  carriedDollars: number;
  compactCostDollars: number;
  budgetDollars: number;
  requestsLeft: MayBeNull<number>;
  overspendDollars: number;
};
