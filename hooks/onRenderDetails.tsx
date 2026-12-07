import type { EngineInterface, On } from "claude-code";

import { DETAILS_ACTIONS, DETAILS_PANE_ID, MODE_BY_ACTION } from "../constants/view.constants";
import { DetailsPane } from "../containers/DetailsPane";
import { readSettingState } from "../state/setting.state";
import type { DetailsAction } from "../types/view.types";
import { compactNow } from "../utils/compact.utils";
import { changeSettings } from "../utils/setting.utils";
import { readSnapshot } from "../utils/snapshot.utils";
import { readDetailsView } from "../utils/view.utils";

async function runDetailsAction($: EngineInterface, action: DetailsAction): Promise<void> {
  switch (action) {
    case DETAILS_ACTIONS.TOGGLE_IDLE: {
      const { settings } = await readSettingState($);

      await changeSettings($, { isIdleCompactOn: !settings.isIdleCompactOn });

      return;
    }

    case DETAILS_ACTIONS.COMPACT_NOW: {
      await compactNow($);

      return;
    }

    case DETAILS_ACTIONS.MODE_OFF:
    case DETAILS_ACTIONS.MODE_ASK:
    case DETAILS_ACTIONS.MODE_AUTO: {
      await changeSettings($, { mode: MODE_BY_ACTION[action] });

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
