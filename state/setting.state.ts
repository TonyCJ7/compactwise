import { atom, read, update } from "claude-code";
import type { EngineInterface } from "claude-code";

import { DEFAULT_SETTINGS } from "../constants/store.constants";
import type { SettingState } from "../types/snapshot.types";
import type { ModOptions, ModSettings } from "../types/state.types";

const options = atom({ plugin: "compactwise", key: "options" } as const, {
  extraPrices: {
    prices: {},
    unread: [],
  },
  keepsPromptText: true,
});
const settings = atom({ plugin: "compactwise", key: "settings" } as const, DEFAULT_SETTINGS);
const isQuestionShown = atom({ plugin: "compactwise", key: "isQuestionShown" } as const, false);

export async function readSettingState($: EngineInterface): Promise<SettingState> {
  return {
    options: await read($, options),
    settings: await read($, settings),
    isQuestionShown: await read($, isQuestionShown),
  };
}

export async function setOptions($: EngineInterface, value: ModOptions): Promise<void> {
  await update($, options, () => value);
}

export async function setSettings($: EngineInterface, value: ModSettings): Promise<void> {
  await update($, settings, () => value);
}

export async function setQuestionShown($: EngineInterface, value: boolean): Promise<void> {
  await update($, isQuestionShown, () => value);
}
