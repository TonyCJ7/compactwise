import { AGENT_TURN_PREFIXES } from "../constants/prompt.constants";
import type { MayBeUndefined } from "../types/common.types";
import type { PromptRecord } from "../types/state.types";
import { previewOf, typedTextOf } from "./format.utils";
import { addParts } from "./price.utils";

export const agentMarkerOf = (text: string): MayBeUndefined<string> => {
  return AGENT_TURN_PREFIXES.find((prefix) => text.startsWith(prefix));
};

export const isAgentTurn = (text: string): boolean => {
  return agentMarkerOf(text) !== undefined;
};

export const runningTurnTextOf = (text: string, keepsPromptText: boolean): string => {
  const typedText = typedTextOf(text);

  if (keepsPromptText) {
    return previewOf(typedText);
  }

  return agentMarkerOf(typedText) ?? "";
};

export const foldAgentTurns = (turns: PromptRecord[]): PromptRecord[] => {
  const prompts: PromptRecord[] = [];

  for (const turn of turns) {
    const previous = prompts.at(-1);

    if (previous === undefined || !isAgentTurn(turn.text)) {
      prompts.push(turn);
      continue;
    }

    prompts[prompts.length - 1] = {
      text: previous.text,
      requests: previous.requests + turn.requests,
      dollars: previous.dollars + turn.dollars,
      parts: addParts(previous.parts, turn.parts),
    };
  }

  return prompts;
};
