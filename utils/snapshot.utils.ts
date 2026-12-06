import type { EngineInterface } from "claude-code";

import { readBudgetState } from "../state/budget.state";
import { readChatState } from "../state/chat.state";
import { readCheckState } from "../state/check.state";
import { readPromptState } from "../state/prompt.state";
import { readSettingState } from "../state/setting.state";
import type { Snapshot } from "../types/snapshot.types";

export async function readSnapshot($: EngineInterface): Promise<Snapshot> {
  return {
    ...(await readChatState($)),
    ...(await readBudgetState($)),
    ...(await readPromptState($)),
    ...(await readSettingState($)),
    ...(await readCheckState($)),
  };
}
