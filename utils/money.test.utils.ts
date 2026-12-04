import { expect } from "claude-code/testing";

const DOLLAR_TOLERANCE = 1e-9;

export const expectDollars = (actual: number, expected: number): void => {
  expect(Math.abs(actual - expected)).toBeLessThan(DOLLAR_TOLERANCE);
};
