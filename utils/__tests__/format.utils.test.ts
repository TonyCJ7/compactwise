import { expect, test } from "claude-code/testing";

import { PROMPT_PREVIEW_CHARACTERS } from "../../constants/view.constants";
import {
  formatAge,
  formatCompactions,
  formatDollars,
  formatMinutes,
  formatSeconds,
  formatShortMinutes,
  formatSignedDollars,
  formatTokens,
  percentOf,
  previewOf,
  typedTextOf,
} from "../format.utils";

const SELECTION_BLOCK = "<ide_selection>The user selected the lines 3 to 5 from /made/up/folder/file.ts:\n"
  + "const total = 1;\nreturn total;\n\nThis may or may not be related to the current task.</ide_selection>\n";
const OPENED_FILE_BLOCK = "<ide_opened_file>The user opened the file /made/up/folder/other.ts in the IDE. "
  + "This may or may not be related to the current task.</ide_opened_file>\n";
const TYPED = "Fix the loop in the parser";

test("the typed text loses the editor's blocks in front of it", () => {
  expect(typedTextOf(`${SELECTION_BLOCK}${TYPED}`)).toBe(TYPED);
  expect(typedTextOf(`${OPENED_FILE_BLOCK}${SELECTION_BLOCK}${TYPED}`)).toBe(TYPED);
  expect(typedTextOf(`${SELECTION_BLOCK}${OPENED_FILE_BLOCK}  ${TYPED}\n`)).toBe(TYPED);
  expect(typedTextOf(TYPED)).toBe(TYPED);
});

test("the typed text keeps a block with no closing tag and a block after the typing", () => {
  const unclosed = `<ide_selection>The user selected the lines 3 to 5 from /made/up/folder/file.ts:\n${TYPED}`;
  const blockAfter = `${TYPED} <ide_selection>made up</ide_selection>`;

  expect(typedTextOf(unclosed)).toBe(unclosed);
  expect(typedTextOf(blockAfter)).toBe(blockAfter);
  expect(typedTextOf(SELECTION_BLOCK)).toBe("");
});

test("the typed text loses every leading block whose name has an underscore", () => {
  const browserBlock = "<browser_instruction>Look at the open tab.</browser_instruction>";

  expect(typedTextOf(`${browserBlock}${TYPED}`)).toBe(TYPED);
  expect(typedTextOf(`<a_b>x</a_b>${TYPED}`)).toBe(TYPED);
  expect(typedTextOf(`${browserBlock}${SELECTION_BLOCK}${TYPED}`)).toBe(TYPED);
  expect(typedTextOf(` ${browserBlock}\n  <a_b>x</a_b>\n${TYPED}`)).toBe(TYPED);
  expect(typedTextOf(browserBlock)).toBe("");
});

test("the typed text keeps a leading block whose name has no underscore, or one that is not closed", () => {
  const notice = "<task-notification>The build in the background finished.</task-notification>";
  const unclosed = `<browser_instruction>Look at the open tab.${TYPED}`;
  const blockAfter = `${TYPED} <browser_instruction>x</browser_instruction>`;

  expect(typedTextOf(notice)).toBe(notice);
  expect(typedTextOf(`<div>x</div>${TYPED}`)).toBe(`<div>x</div>${TYPED}`);
  expect(typedTextOf(unclosed)).toBe(unclosed);
  expect(typedTextOf(blockAfter)).toBe(blockAfter);
});

test("tokens are shown short", () => {
  expect(formatTokens(400000)).toBe("400K");
  expect(formatTokens(1000000)).toBe("1M");
  expect(formatTokens(1234567)).toBe("1.23M");
  expect(formatTokens(999)).toBe("999");
});

test("dollars are shown to the cent, and a figure below one cent says so", () => {
  expect(formatDollars(1.68)).toBe("$1.68");
  expect(formatDollars(6.4)).toBe("$6.40");
  expect(formatDollars(0.01)).toBe("$0.01");
  expect(formatDollars(0.0099)).toBe("under $0.01");
  expect(formatDollars(0.004)).toBe("under $0.01");
  expect(formatDollars(0)).toBe("$0.00");
});

test("a figure below zero has its minus sign in front of the dollar sign", () => {
  expect(formatSignedDollars(-1.08)).toBe("-$1.08");
  expect(formatSignedDollars(-0.01)).toBe("-$0.01");
  expect(formatSignedDollars(-0.004)).toBe("$0.00");
  expect(formatSignedDollars(0.004)).toBe("$0.00");
  expect(formatSignedDollars(0)).toBe("$0.00");
  expect(formatSignedDollars(0.72)).toBe("$0.72");
  expect(formatSignedDollars(2.1)).toBe("$2.10");
});

test("seconds have one decimal", () => {
  expect(formatSeconds(1400)).toBe("1.4 s");
  expect(formatSeconds(1449)).toBe("1.4 s");
  expect(formatSeconds(0)).toBe("0.0 s");
  expect(formatSeconds(12000)).toBe("12.0 s");
});

test("one compaction is singular, and any other count is plural", () => {
  expect(formatCompactions(1)).toBe("1 compaction");
  expect(formatCompactions(2)).toBe("2 compactions");
  expect(formatCompactions(0)).toBe("0 compactions");
});

test("minutes are whole and at least one", () => {
  expect(formatMinutes(540000)).toBe("9 min");
  expect(formatMinutes(89999)).toBe("1 min");
  expect(formatMinutes(90000)).toBe("2 min");
  expect(formatMinutes(1)).toBe("1 min");
  expect(formatMinutes(0)).toBe("1 min");
});

test("short minutes are whole, at least one, and end in m", () => {
  expect(formatShortMinutes(2520000)).toBe("42m");
  expect(formatShortMinutes(89999)).toBe("1m");
  expect(formatShortMinutes(90000)).toBe("2m");
  expect(formatShortMinutes(1)).toBe("1m");
  expect(formatShortMinutes(0)).toBe("1m");
});

test("an age is whole minutes under an hour, whole hours under two days, then whole days", () => {
  const minute = 60000;
  const hour = 60 * minute;

  expect(formatAge(0)).toBe("1 min");
  expect(formatAge(59 * minute)).toBe("59 min");
  expect(formatAge(60 * minute - 1)).toBe("59 min");
  expect(formatAge(60 * minute)).toBe("1 h");
  expect(formatAge(47 * hour)).toBe("47 h");
  expect(formatAge(48 * hour - 1)).toBe("47 h");
  expect(formatAge(48 * hour)).toBe("2 days");
  expect(formatAge(72 * hour)).toBe("3 days");
  expect(formatAge(72 * hour + 23 * hour)).toBe("3 days");
});

test("the share of the window is a whole percent, and zero when there is no window", () => {
  expect(percentOf(400000, 1000000)).toBe(40);
  expect(percentOf(1200000, 1000000)).toBe(120);
  expect(percentOf(0, 1000000)).toBe(0);
  expect(percentOf(400000, 0)).toBe(0);
});

test("a preview joins white space, trims and keeps the first characters", () => {
  const seventyLetters = "a".repeat(70);

  expect(previewOf(seventyLetters)).toBe("a".repeat(PROMPT_PREVIEW_CHARACTERS));
  expect(previewOf("  Fix\n\nthe \t loop  ")).toBe("Fix the loop");
  expect(previewOf("     ")).toBe("");
  expect(previewOf("\n\n\n")).toBe("");
});

test("a preview never cuts an emoji in half", () => {
  const preview = previewOf(`${"a".repeat(PROMPT_PREVIEW_CHARACTERS - 1)}😀😀`);

  expect(Array.from(preview)).toHaveLength(PROMPT_PREVIEW_CHARACTERS);
  expect(preview).toEndWith("😀");
});

test("a preview counts a flag or an emoji with a skin tone as one character and keeps it whole", () => {
  const letters = "a".repeat(PROMPT_PREVIEW_CHARACTERS - 1);

  expect(previewOf(`${letters}🇯🇵🇯🇵`)).toBe(`${letters}🇯🇵`);
  expect(previewOf(`${letters}👍🏽👍🏽`)).toBe(`${letters}👍🏽`);
});
