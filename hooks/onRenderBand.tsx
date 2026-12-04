import type { On } from "claude-code";

import { Band } from "../containers/Band";
import { readSnapshot } from "../utils/snapshot.utils";
import { readBandView } from "../utils/view.utils";

export function onRenderBand(on: On): void {
  on("ui.render", { component: "AbovePrompt" }, async ($, e, next) => {
    if (e.props.hasSurvey) {
      return next(e);
    }

    const view = readBandView(await readSnapshot($), e.props.isWorking);

    if (view === null) {
      return next(e);
    }

    return <Band elements={$.ui.resolve(e)} surface={e.surface} view={view} />;
  });
}
