import type { ModelCompleteResult } from "claude-code";

import type { MapToUnion } from "./common.types";
import type { MayBeNull, PromptRecord, Tracking } from "./state.types";
import type { CHECK_DECISIONS } from "../constants/check.constants";

export type Digest = {
  taskStart: string;
  lastPrompts: string[];
  editedFiles: string[];
  answerStart: string;
  answerEnd: string;
  isQuestionAsked: boolean;
  isToolFailed: boolean;
  promptStart: string;
  promptEnd: string;
};

export type TextEnds = {
  start: string;
  end: string;
};

export type Habits = {
  averageRequests: MayBeNull<number>;
  largePromptSize: number;
  examples: PromptRecord[];
  largest: PromptRecord[];
};

export type BreakVerdict = {
  isBreak: boolean;
  confidence: number;
};

export type CheckDecision = MapToUnion<typeof CHECK_DECISIONS>;

export type CheckDecisionInput = {
  requestsLeft: number;
  estimate: MayBeNull<number>;
  verdict: MayBeNull<BreakVerdict>;
};

export type CheckRelease = () => void;

export type SettledCall = {
  result: MayBeNull<ModelCompleteResult>;
  settledAt: number;
};

export type TrackingChange = (tracking: Tracking) => Tracking;
