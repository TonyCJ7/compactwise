import type { EngineInterface, On } from "claude-code";

import { CHECK_STATUSES } from "../constants/check.constants";
import { BAND_ACTIONS, DETAILS_PANE_ID, DETAILS_PANE_TITLE, MODE_BY_ACTION } from "../constants/view.constants";
import { Band } from "../containers/Band";
import { claimCheckStatus } from "../state/check.state";
import type { BandAction } from "../types/view.types";
import { compactNow } from "../utils/compact.utils";
import { compactThenSend, sendHeld } from "../utils/held.utils";
import { changeSettings, refreshSettings } from "../utils/setting.utils";
import { readSnapshot } from "../utils/snapshot.utils";
import { readBandView } from "../utils/view.utils";

async function runBandAction($: EngineInterface, action: BandAction): Promise<void> {
  switch (action) {
    case BAND_ACTIONS.DETAILS: {
      await refreshSettings($);
      await $.ui.open({
        id: DETAILS_PANE_ID,
        title: DETAILS_PANE_TITLE,
        focus: true,
        closeOnEscape: true,
      });

      return;
    }

    case BAND_ACTIONS.COMPACT_NOW: {
      await compactNow($);

      return;
    }

    case BAND_ACTIONS.COMPACT_THEN_SEND: {
      if (await claimCheckStatus($, CHECK_STATUSES.ASKING, CHECK_STATUSES.COMPACTING)) {
        await compactThenSend($);
      }

      return;
    }

    case BAND_ACTIONS.SEND_AS_IS: {
      await sendHeld($);

      return;
    }

    case BAND_ACTIONS.MODE_OFF:
    case BAND_ACTIONS.MODE_ASK:
    case BAND_ACTIONS.MODE_AUTO: {
      await changeSettings($, { mode: MODE_BY_ACTION[action] });

      return;
    }
  }
}

export function onRenderBand(on: On): void {
  on("ui.render", { component: "AbovePrompt" }, async ($, e, next) => {
    if (e.props.hasSurvey) {
      return next(e);
    }

    const view = readBandView(await readSnapshot($), e.props.isWorking);

    if (view === null) {
      return next(e);
    }

    return (
      <Band
        elements={$.ui.resolve(e)}
        surface={e.surface}
        view={view}
        onAction={(action) => runBandAction($, action)}
      />
    );
  });
}
