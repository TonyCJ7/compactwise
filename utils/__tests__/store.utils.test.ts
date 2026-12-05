import { expect, test } from "claude-code/testing";
import type { Engine } from "claude-code/testing";

import { RECENT_REQUEST_COUNTS_KEY } from "../../constants/store.constants";
import type { FakeChat } from "../../types/chat.test.types";
import { fakeChat, sendPrompt } from "../chat.test.utils";
import { toPrompts } from "../kept.utils";

const chatWithCounts = (counts: unknown): FakeChat => ({
  model: "claude-fable-5-2",
  tokens: 400000,
  store: {
    [RECENT_REQUEST_COUNTS_KEY]: counts,
  },
  keptBefore: {},
  kept: {},
});

const startSession = async ($: Engine): Promise<void> => {
  await $.session.start({ cwd: "/", surface: "vscode", isInteractive: true });
};

test("a store write that is refused still gives the chat the new list", async ($, on) => {
  const chat = chatWithCounts([4]);

  on("store.set", { key: RECENT_REQUEST_COUNTS_KEY }, () => ({ deny: "the store's lock is busy" }));
  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "one", "Rename the parser's entry point", 2);

  expect(chat.kept.recentRequestCounts?.value).toEqual([4, 2]);
  expect(chat.store?.[RECENT_REQUEST_COUNTS_KEY]).toEqual([4]);
  expect(toPrompts(chat.kept.promptLog?.value).map((prompt) => prompt.text)).toEqual([
    "Rename the parser's entry point",
  ]);
});

test("a store read that is refused is an empty list", async ($, on) => {
  const chat = chatWithCounts([4]);

  on("store.get", { key: RECENT_REQUEST_COUNTS_KEY }, () => ({ deny: "the store cannot be read" }));
  fakeChat(on, chat);
  await startSession($);

  expect(chat.kept.recentRequestCounts?.value).toEqual([]);
});

test("an agent's turn with no count before it becomes the first count", async ($, on) => {
  const chat = chatWithCounts([]);

  fakeChat(on, chat);
  await startSession($);
  await sendPrompt($, "notice", "<task-notification>The build in the background finished.</task-notification>", 3);

  expect(chat.store?.[RECENT_REQUEST_COUNTS_KEY]).toEqual([3]);
});
