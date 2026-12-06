import type { CostParts, PromptRecord } from "../types/state.types";

export const AGENT_TURN_PREFIXES = ["<task-notification>", "<agent-message"] as const;

export const PROMPTS_KEPT = 50;

export const EMPTY_PARTS: CostParts = {
  cacheRead: 0,
  cacheWrite: 0,
  output: 0,
  input: 0,
};

export const EMPTY_TURN: PromptRecord = {
  text: "",
  requests: 0,
  dollars: 0,
  parts: EMPTY_PARTS,
};
