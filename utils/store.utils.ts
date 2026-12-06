import type { EngineInterface } from "claude-code";

import { RECENT_KEPT } from "../constants/budget.constants";
import { SETTINGS_KEY } from "../constants/store.constants";
import type { ModSettings } from "../types/state.types";
import { toRecentList, toSettings } from "./kept.utils";

export async function readRecentList($: EngineInterface, key: string): Promise<number[]> {
  const stored = await $.store.get(key).catch(() => undefined);

  return toRecentList(stored);
}

// Other chats hold the store's lock at times, and a write that cannot get it must not fail the turn.
async function writeRecentList($: EngineInterface, key: string, list: number[]): Promise<number[]> {
  await $.store.set(key, list).catch(() => undefined);

  return list;
}

export async function pushRecent($: EngineInterface, key: string, value: number): Promise<number[]> {
  const list = await readRecentList($, key);

  return writeRecentList($, key, [...list, value].slice(-RECENT_KEPT));
}

export async function addToLastRecent($: EngineInterface, key: string, value: number): Promise<number[]> {
  const list = await readRecentList($, key);
  const last = list.at(-1);

  if (last === undefined) {
    return writeRecentList($, key, [value]);
  }

  return writeRecentList($, key, [...list.slice(0, -1), last + value]);
}

export async function readSettings($: EngineInterface): Promise<ModSettings> {
  const stored = await $.store.get(SETTINGS_KEY).catch(() => undefined);

  return toSettings(stored);
}

export async function saveSettings($: EngineInterface, settings: ModSettings): Promise<void> {
  await $.store.set(SETTINGS_KEY, settings);
}
