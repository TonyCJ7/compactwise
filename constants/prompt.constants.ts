import type { PromptRecord } from "../types/state.types";

export const AGENT_TURN_PREFIXES = ["<task-notification>", "<agent-message"] as const;

export const PROMPTS_KEPT = 50;

export const EMPTY_TURN: PromptRecord = {
  text: "",
  requests: 0,
  dollars: 0,
};
