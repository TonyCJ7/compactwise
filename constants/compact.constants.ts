export const COMPACT_KINDS = {
  NOW: "now",
  IDLE: "idle",
  BEFORE_PROMPT: "beforePrompt",
} as const;

export const COMPACT_STATUSES = {
  DONE: "done",
  SKIPPED: "skipped",
  FAILED: "failed",
} as const;

export const COMPACT_INSTRUCTIONS = {
  [COMPACT_KINDS.NOW]: "The work is still in progress. Keep the exact details the current task needs: "
    + "error output, the lines under discussion, and open questions.",
  [COMPACT_KINDS.IDLE]: "Write a plain summary of the chat so far.",
  [COMPACT_KINDS.BEFORE_PROMPT]: "The previous work is finished. The summary is for the next task, "
    + "and the next prompt follows. Keep open work, decisions with their reasons, and file paths.",
} as const;

export const NEXT_PROMPT_HEADING = "The next prompt:";

export const COMPACT_COMMAND = "compact";

export const HEADLESS_REFUSAL = /\bheadless\b/;

export const TURN_RUNNING_REASON = "Claude is still working";

export const ALREADY_COMPACTING_REASON = "A compact is already running";

export const COMPACT_STARTED_TEXT = "Compactwise is compacting this chat. This takes a minute or two.";

export const COMPACT_TOAST_PREFIXES = {
  [COMPACT_STATUSES.SKIPPED]: "Compact was skipped: ",
  [COMPACT_STATUSES.FAILED]: "Compact failed: ",
} as const;
