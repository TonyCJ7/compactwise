import type { EngineInterface, On } from "claude-code";

import { DETAILS_ACTIONS, DETAILS_PANE_ID, SETTINGS_NOT_SAVED_TEXT } from "../constants/view.constants";
import { DetailsPane } from "../containers/DetailsPane";
import { readSettingState, setSettings } from "../state/setting.state";
import type { DetailsAction } from "../types/view.types";
import { readSnapshot } from "../utils/snapshot.utils";
import { saveSettings } from "../utils/store.utils";
import { readDetailsView } from "../utils/view.utils";

async function runDetailsAction($: EngineInterface, action: DetailsAction): Promise<void> {
  switch (action) {
    case DETAILS_ACTIONS.TOGGLE_IDLE: {
      const { settings } = await readSettingState($);
      const toggled = {
        ...settings,
        isIdleCompactOn: !settings.isIdleCompactOn,
      };
      const isSaved = await saveSettings($, toggled).then(() => true, () => false);

      if (!isSaved) {
        $.ui.toast(SETTINGS_NOT_SAVED_TEXT);

        return;
      }

      await setSettings($, toggled);

      return;
    }
  }
}

export function onRenderDetails(on: On): void {
  on("ui.render", { component: "Pane", requestId: DETAILS_PANE_ID }, async ($, e) => {
    const view = readDetailsView(await readSnapshot($));

    return (
      <DetailsPane
        elements={$.ui.resolve(e)}
        surface={e.surface}
        view={view}
        onAction={(action) => runDetailsAction($, action)}
      />
    );
  });
}
