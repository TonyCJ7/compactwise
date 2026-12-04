import type { On, PluginOptions } from "claude-code";

import { startChat, toModOptions } from "../utils/chat.utils";

export function onSessionLoad(on: On, options: PluginOptions): void {
  const modOptions = toModOptions(options);

  // A swap wipes the plain values and raises no session.start. A state read here still shows the chat before it.
  on("session.load", async ($, e, next) => {
    const result = await next(e);

    if (result.id !== undefined) {
      await startChat($, modOptions);
    }

    return result;
  });
}
