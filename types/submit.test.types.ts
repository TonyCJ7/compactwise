import type { ModelCompleteInput, ModelCompleteResult, PromptSubmitInput, SessionMessage } from "claude-code";
import type { MockClock } from "claude-code/testing";

import type { FakeChat } from "./chat.test.types";
import type { MayBeNull } from "./state.types";

export type FakeCall = {
  result: MayBeNull<ModelCompleteResult>;
  afterMs: number;
};

export type FakeModel = {
  estimate: FakeCall;
  breakCheck: FakeCall;
  messages: SessionMessage[];
  messagesRefusal?: string;
  calls: ModelCompleteInput[];
};

export type PromptBox = {
  entered: PromptSubmitInput[];
  fills: string[];
  slowText?: string;
};

export type SubmitRun = {
  chat: FakeChat;
  clock: MockClock;
  model: FakeModel;
  box: PromptBox;
  toasts: string[];
};
