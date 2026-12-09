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

const SUMMARY_RULES = "Write the summary as short as it can be without losing a fact that matters. "
  + "Give the most recent prompts the most room: what was asked, what was done, the decisions and their reasons, "
  + "file paths, commands, errors and open questions, each in a few words. "
  + "Keep every rule and correction the user gave, in short. "
  + "Reduce older finished work to one line each.";

export const COMPACT_INSTRUCTIONS = {
  [COMPACT_KINDS.NOW]: `The work is still in progress. ${SUMMARY_RULES} `
    + "Keep the exact state of the current task: the lines under discussion, the last error and the next step.",
  [COMPACT_KINDS.IDLE]: `The chat is paused and may go on later. ${SUMMARY_RULES}`,
  [COMPACT_KINDS.BEFORE_PROMPT]: `A new prompt follows this summary. ${SUMMARY_RULES} `
    + "Keep anything the new prompt may build on.",
} as const;

export const NEXT_PROMPT_HEADING = "The next prompt:";

export const COMPACT_COMMAND = "compact";

export const HEADLESS_REFUSAL = /\bheadless\b/;

export const TURN_RUNNING_REASON = "Claude is still working";

export const ALREADY_COMPACTING_REASON = "A compact is already running";

export const COMPACT_STARTED_TEXT = "Compactwise is compacting this chat. This takes a minute or two.";

export const COMPACT_FINISHED_TEXT = "The compact above was done by the Compactwise plugin.";

export const COMPACT_TOAST_PREFIXES = {
  [COMPACT_STATUSES.SKIPPED]: "Compact was skipped: ",
  [COMPACT_STATUSES.FAILED]: "Compact failed: ",
} as const;
