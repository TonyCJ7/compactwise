import type { ModelCompleteRequest, SessionMessage } from "claude-code";

import {
  BREAK_INSTRUCTIONS,
  BREAK_LIMIT_MS,
  BREAK_SCHEMA,
  CHECK_EFFORT,
  CHECK_MAX_TOKENS,
  CHECK_MODEL,
  DIGEST_CUTS,
  DIGEST_FILE_NAME_CHARACTERS,
  DIGEST_FILES_KEPT,
  DIGEST_LABELS,
  DIGEST_LAST_PROMPTS_KEPT,
  EDIT_TOOLS,
  ESTIMATE_INSTRUCTIONS,
  ESTIMATE_LIMIT_MS,
  ESTIMATE_SCHEMA,
  NOT_PROMPT_PREFIXES,
} from "../constants/check.constants";
import type { Digest, Habits, TextEnds } from "../types/check.types";
import type { PromptRecord } from "../types/state.types";
import { formatRequests, typedTextOf } from "./format.utils";

export const firstCharacters = (text: string, length: number): string => {
  return Array.from(text).slice(0, length).join("");
};

const lastCharacters = (text: string, length: number): string => {
  const characters = Array.from(text);

  return characters.slice(Math.max(0, characters.length - length)).join("");
};

const endsOf = (text: string, startLength: number, endLength: number): TextEnds => {
  const characters = Array.from(text);

  return {
    start: characters.slice(0, startLength).join(""),
    end: lastCharacters(characters.slice(startLength).join(""), endLength),
  };
};

const isPrompt = (message: SessionMessage): boolean => {
  const text = typedTextOf(message.text);

  return message.role === "user" && text !== "" && !NOT_PROMPT_PREFIXES.some((prefix) => text.startsWith(prefix));
};

const editedFilesOf = (messages: readonly SessionMessage[]): string[] => {
  const paths = messages
    .filter((message) => message.role === "assistant")
    .flatMap((message) => message.toolUses)
    .filter((toolUse) => EDIT_TOOLS.some((tool) => tool === toolUse.tool))
    .flatMap((toolUse) => {
      const filePath = toolUse.input.file_path;

      return typeof filePath === "string"
        ? [filePath]
        : [];
    });

  return [...new Set(paths)]
    .slice(0, DIGEST_FILES_KEPT)
    .map((path) => lastCharacters(path, DIGEST_FILE_NAME_CHARACTERS));
};

const isToolFailedIn = (messages: readonly SessionMessage[]): boolean => {
  return messages.some((message) => {
    return message.toolUses.some((toolUse) => toolUse.isError === true)
      || (message.toolResults ?? []).some((result) => result.isError);
  });
};

export const buildDigest = (messages: readonly SessionMessage[], newPrompt: string): Digest => {
  const prompts = messages.filter(isPrompt).map((message) => typedTextOf(message.text));
  const sinceLastPrompt = messages.slice(messages.findLastIndex(isPrompt) + 1);
  const answerText = sinceLastPrompt
    .filter((message) => message.role === "assistant")
    .map((message) => typedTextOf(message.text))
    .findLast((text) => text !== "") ?? "";
  const answer = endsOf(answerText, DIGEST_CUTS.ANSWER_START, DIGEST_CUTS.ANSWER_END);
  const prompt = endsOf(typedTextOf(newPrompt), DIGEST_CUTS.PROMPT_START, DIGEST_CUTS.PROMPT_END);

  return {
    taskStart: firstCharacters(prompts[0] ?? "", DIGEST_CUTS.TASK_START),
    lastPrompts: prompts
      .slice(1)
      .slice(-DIGEST_LAST_PROMPTS_KEPT)
      .map((text) => firstCharacters(text, DIGEST_CUTS.LAST_PROMPT)),
    editedFiles: editedFilesOf(sinceLastPrompt),
    answerStart: answer.start,
    answerEnd: answer.end,
    isQuestionAsked: answerText.endsWith("?"),
    isToolFailed: isToolFailedIn(sinceLastPrompt),
    promptStart: prompt.start,
    promptEnd: prompt.end,
  };
};

const partOf = (label: string, text: string): string => {
  if (text === "") {
    return "";
  }

  return `${label}:\n${text}`;
};

const yesOrNo = (value: boolean): string => {
  return value
    ? "yes"
    : "no";
};

const digestPartsOf = (digest: Digest): string[] => {
  return [
    partOf(DIGEST_LABELS.TASK_START, digest.taskStart),
    ...digest.lastPrompts.map((text) => partOf(DIGEST_LABELS.LAST_PROMPT, text)),
    partOf(DIGEST_LABELS.EDITED_FILES, digest.editedFiles.join("\n")),
    partOf(DIGEST_LABELS.ANSWER_START, digest.answerStart),
    partOf(DIGEST_LABELS.ANSWER_END, digest.answerEnd),
    partOf(DIGEST_LABELS.QUESTION_ASKED, yesOrNo(digest.isQuestionAsked)),
    partOf(DIGEST_LABELS.TOOL_FAILED, yesOrNo(digest.isToolFailed)),
    partOf(DIGEST_LABELS.PROMPT_START, digest.promptStart),
    partOf(DIGEST_LABELS.PROMPT_END, digest.promptEnd),
  ];
};

const lineOf = ({ text, requests }: PromptRecord): string => {
  return `${formatRequests(requests)}: ${text}`;
};

const habitPartsOf = ({ averageRequests, largePromptSize, examples, largest }: Habits): string[] => {
  const average = averageRequests === null
    ? ""
    : String(averageRequests);

  return [
    partOf(DIGEST_LABELS.AVERAGE_REQUESTS, average),
    partOf(DIGEST_LABELS.LARGE_PROMPT_SIZE, formatRequests(largePromptSize)),
    partOf(DIGEST_LABELS.EXAMPLES, examples.map(lineOf).join("\n")),
    partOf(DIGEST_LABELS.LARGEST, largest.map(lineOf).join("\n")),
  ];
};

const messageOf = (parts: string[]): string => {
  return parts.filter((part) => part !== "").join("\n\n");
};

export const estimateRequest = (digest: Digest, habits: Habits): ModelCompleteRequest => {
  return {
    model: CHECK_MODEL,
    system: ESTIMATE_INSTRUCTIONS,
    prompt: messageOf([...digestPartsOf(digest), ...habitPartsOf(habits)]),
    maxTokens: CHECK_MAX_TOKENS,
    effort: CHECK_EFFORT,
    schema: ESTIMATE_SCHEMA,
    timeoutMs: ESTIMATE_LIMIT_MS,
  };
};

export const breakRequest = (digest: Digest): ModelCompleteRequest => {
  return {
    model: CHECK_MODEL,
    system: BREAK_INSTRUCTIONS,
    prompt: messageOf(digestPartsOf(digest)),
    maxTokens: CHECK_MAX_TOKENS,
    effort: CHECK_EFFORT,
    schema: BREAK_SCHEMA,
    timeoutMs: BREAK_LIMIT_MS,
  };
};
