import type { SessionContextBreakdown } from "claude-code";

import { MESSAGES_ROW, USED_KIND } from "../constants/budget.constants";
import type { MayBeUndefined } from "../types/common.types";
import type { MayBeNull } from "../types/state.types";

export const fixedPartOf = (breakdown: MayBeUndefined<SessionContextBreakdown>): MayBeNull<number> => {
  const usedRows = (breakdown?.categories ?? []).filter((row) => row.kind === USED_KIND);

  if (usedRows.length === 0 || usedRows.some((row) => row.id === undefined)) {
    return null;
  }

  return usedRows
    .filter((row) => row.id !== MESSAGES_ROW)
    .reduce((sum, row) => sum + row.tokens, 0);
};
