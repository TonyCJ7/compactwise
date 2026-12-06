import type { EngineInterface } from "claude-code";

import { SETTINGS_NOT_SAVED_TEXT } from "../constants/view.constants";
import { readSettingState, setQuestionShown, setSettings } from "../state/setting.state";
import type { ModSettings } from "../types/state.types";
import { changeStoredSettings, readSettings } from "./store.utils";

export async function refreshSettings($: EngineInterface): Promise<ModSettings> {
  const stored = await readSettings($);

  if (stored === null) {
    const { settings } = await readSettingState($);

    return settings;
  }

  await setSettings($, stored);

  return stored;
}

export async function changeSettings($: EngineInterface, change: Partial<ModSettings>): Promise<void> {
  const saved = await changeStoredSettings($, change).catch(() => null);

  if (saved === null) {
    $.ui.toast(SETTINGS_NOT_SAVED_TEXT);

    return;
  }

  await setSettings($, saved);

  if (saved.mode !== null) {
    await setQuestionShown($, false);
  }
}
