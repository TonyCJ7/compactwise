import type { CostParts, MayBeNull, PromptRecord } from "../types/state.types";

export const promptOf = (
  text: string,
  requests: number,
  dollars: number,
  parts: MayBeNull<CostParts>,
): PromptRecord => {
  return {
    text,
    requests,
    dollars,
    parts,
  };
};

export const partsOf = (cacheRead: number, cacheWrite: number, output: number, input: number): CostParts => {
  return {
    cacheRead,
    cacheWrite,
    output,
    input,
  };
};

export const HIGHEST_SAMPLE_PROMPT = promptOf(
  "review everything about to be committed",
  14,
  1.32,
  partsOf(0.86, 0.18, 0.25, 0.03),
);

export const SAMPLE_PROMPTS: PromptRecord[] = [
  promptOf("set up the price table for the new models", 6, 0.43, partsOf(0.22, 0.09, 0.11, 0.01)),
  promptOf("why does the idle test fail on the second run", 4, 0.3, partsOf(0.19, 0.04, 0.06, 0.01)),
  promptOf("refactor the band so the buttons wrap", 9, 0.79, partsOf(0.48, 0.12, 0.17, 0.02)),
  promptOf("add a toast when the compact is skipped", 3, 0.25, partsOf(0.17, 0.03, 0.04, 0.01)),
  HIGHEST_SAMPLE_PROMPT,
  promptOf("fix the two findings and run the tests", 7, 0.65, partsOf(0.46, 0.08, 0.1, 0.01)),
  promptOf("explain the slow estimate rule in simple terms", 2, 0.19, partsOf(0.14, 0.02, 0.03, 0)),
  promptOf("update the README note about stored prompts", 5, 0.49, partsOf(0.36, 0.05, 0.07, 0.01)),
];

export const SAMPLE_RECT = "<rect x=\"240.9\" y=\"71.8\" width=\"23.9\" height=\"70.2\" fill=\"#D56A47\"/>";
