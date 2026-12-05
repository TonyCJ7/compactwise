import type { On } from "claude-code";

import { DETAILS_PANE_ID } from "../constants/view.constants";
import { DetailsPane } from "../containers/DetailsPane";
import { readSnapshot } from "../utils/snapshot.utils";
import { readDetailsView } from "../utils/view.utils";

export function onRenderDetails(on: On): void {
  on("ui.render", { component: "Pane", requestId: DETAILS_PANE_ID }, async ($, e) => {
    const view = readDetailsView(await readSnapshot($));

    return <DetailsPane elements={$.ui.resolve(e)} surface={e.surface} view={view} />;
  });
}
