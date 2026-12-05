import type { ModelUsage } from "claude-code";

import type { MapToUnion } from "./common.types";
import type { MayBeNull } from "./state.types";
import type { COMPACT_KINDS, COMPACT_STATUSES } from "../constants/compact.constants";

export type CompactKind = MapToUnion<typeof COMPACT_KINDS>;

export type CompactStatus = MapToUnion<typeof COMPACT_STATUSES>;

export type CompactOutcome = {
  status: CompactStatus;
  reason: MayBeNull<string>;
  tokensBefore: MayBeNull<number>;
  tokensAfter: MayBeNull<number>;
  usage: MayBeNull<ModelUsage>;
};
