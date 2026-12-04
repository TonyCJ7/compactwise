import { atom, read, update } from "claude-code";
import type { EngineInterface } from "claude-code";

import type { SettingState } from "../types/snapshot.types";
import type { ModOptions } from "../types/state.types";

const options = atom({ plugin: "compactwise", key: "options" } as const, {
  extraPrices: {
    prices: {},
    unread: [],
  },
  keepsPromptText: true,
});

export async function readSettingState($: EngineInterface): Promise<SettingState> {
  return {
    options: await read($, options),
  };
}

export async function setOptions($: EngineInterface, value: ModOptions): Promise<void> {
  await update($, options, () => value);
}
