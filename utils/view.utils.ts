import type { RenderSurface, Space } from "claude-code";

import { CHECK_STATUSES } from "../constants/check.constants";
import {
  ASKING_TEXT,
  AUTO_COMPACT_NOTICE,
  BAND_ACTIONS,
  CHECKED_MARK,
  CHECKING_TEXT,
  CHOSEN_MARK,
  COMPACT_FIRST_TEXT,
  COMPACT_IF_MORE_TEXT,
  COMPACT_NOW_LABEL,
  COMPACT_THEN_SEND_LABEL,
  COMPACTING_TEXT,
  DETAILS_ACTIONS,
  DETAILS_ROW_LABELS,
  ESTIMATE_MARK,
  IDLE_HOTKEY,
  IDLE_SETTING_LABEL,
  IDLE_SETTING_TEXT,
  LEVEL_COLORS,
  LEVEL_DOT,
  LEVELS,
  MODE_ACTIONS_NAMES,
  MODE_BY_ACTION,
  MODE_HOTKEYS,
  MODE_LABELS,
  MODE_SETTING_LABEL,
  NEXT_PROMPT_BUDGET_LEAD,
  NEXT_PROMPT_LEAD,
  NO_COMPACT_NEEDED_TEXT,
  NO_PROMPT_TEXT,
  NOT_CHOSEN_MARK,
  NOT_NEEDED_TEXT,
  QUIET_COLOR,
  ROW_GAP,
  SEND_AS_IS_LABEL,
  SURFACES,
  TERMINAL_LEVEL_COLORS,
  TIGHT_ROW_GAP,
  TRACKING_ROW_LABELS,
  UNCHECKED_MARK,
} from "../constants/view.constants";
import type { Budget } from "../types/budget.types";
import type { MayBeUndefined } from "../types/common.types";
import type { Snapshot } from "../types/snapshot.types";
import type {
  CacheReading,
  ContextReading,
  MayBeNull,
  ModelPrice,
  ModSettings,
  PromptRecord,
  Tracking,
} from "../types/state.types";
import type {
  BandButton,
  BandQuestion,
  BandView,
  CardText,
  DetailsRow,
  DetailsView,
  Level,
  LevelColors,
  Note,
  PaneButton,
  PromptRow,
  QuietText,
  SettingView,
  TrackingRow,
} from "../types/view.types";
import { isNearAutoCompact, isNearlyFull, largePromptSize, levelFor, readBudget } from "./budget.utils";
import { cacheNotice, isNearExpiry, timeLeftMs } from "./cache.utils";
import { readCostChart } from "./chart.utils";
import {
  formatCompactions,
  formatDollars,
  formatMinutes,
  formatRequests,
  formatSeconds,
  formatShortMinutes,
  formatSignedDollars,
  formatTokens,
  percentOf,
  requestsWordOf,
} from "./format.utils";
import { findPrice, readDollars, writeDollars } from "./price.utils";
import { estimateError, netSavedDollars, typicalWaitMs } from "./tracking.utils";

const RAISE_WINDOW_TEXT = " Raise the auto-compact window to go on.";
const MODEL_VENDOR_PREFIX = /^claude-/;

const markedIf = (isMarked: boolean, text: string): string => {
  return isMarked
    ? `${ESTIMATE_MARK}${text}`
    : text;
};

const isCacheCold = (cache: CacheReading, timeLeft: MayBeNull<number>): boolean => {
  return !cache.isWarm || (timeLeft !== null && timeLeft <= 0);
};

const isCacheExpired = (cache: MayBeNull<CacheReading>, now: number): boolean => {
  if (cache === null) {
    return false;
  }

  return isCacheCold(cache, timeLeftMs(cache, now));
};

// Until a request runs after a compact or a clear, the reading is of a cache the next request does not read.
const shownCacheOf = ({ cache, promptLog, runningTurn }: Snapshot): MayBeNull<CacheReading> => {
  const hasRequestSinceReset = promptLog.length > 0 || runningTurn.requests > 0;

  return hasRequestSinceReset
    ? cache
    : null;
};

const cacheStatusOf = (cache: MayBeNull<CacheReading>, now: number, isMeasured: boolean): MayBeNull<Note> => {
  if (cache === null) {
    return null;
  }

  const timeLeft = timeLeftMs(cache, now);

  if (isCacheCold(cache, timeLeft)) {
    return {
      level: LEVELS.PAST,
      text: `${cache.lifetime} cache expired`,
    };
  }

  if (timeLeft === null) {
    return {
      level: LEVELS.CALM,
      text: `${cache.lifetime} cache`,
    };
  }

  return {
    level: isNearExpiry(cache.lifetime, timeLeft)
      ? LEVELS.NEAR
      : LEVELS.CALM,
    text: `${cache.lifetime} cache ${markedIf(!isMeasured, formatShortMinutes(timeLeft))}`,
  };
};

const autoCompactNoticeOf = (context: ContextReading, budget: MayBeNull<Budget>): MayBeUndefined<Note> => {
  const requestsLeft = budget?.requestsLeft ?? 0;

  if (context.autoCompact === null || !isNearAutoCompact(context) || requestsLeft <= 0) {
    return undefined;
  }

  const raise = context.autoCompact.windowTokens < context.window
    ? RAISE_WINDOW_TEXT
    : "";

  return {
    level: LEVELS.NEAR,
    text: `Auto-compact is close. It runs ${formatRequests(requestsLeft)} before a compact pays off.${raise}`,
  };
};

const noticesOf = (
  snapshot: Snapshot,
  price: MayBeUndefined<ModelPrice>,
  budget: MayBeNull<Budget>,
  isWorking: boolean,
): Note[] => {
  const { context, now, model, options } = snapshot;
  const cache = shownCacheOf(snapshot);
  const notices: Note[] = [];
  const autoCompact = isCacheExpired(cache, now)
    ? undefined
    : autoCompactNoticeOf(context, budget);

  if (isNearlyFull(context)) {
    notices.push({
      level: LEVELS.PAST,
      text: `Context is ${percentOf(context.tokens, context.window)}% full.`,
    });
  }

  if (autoCompact !== undefined) {
    notices.push(autoCompact);
  }

  const expiry = price === undefined || isWorking
    ? undefined
    : cacheNotice({
      cache,
      now,
      tokens: context.tokens,
      price,
    });

  if (expiry !== undefined) {
    notices.push(expiry);
  }

  if (model !== null && price === undefined) {
    notices.push({
      level: LEVELS.NOTE,
      text: `No price data for ${model}, so costs are not shown. Add its price in the "Extra model prices" option.`,
    });
  }

  const { unread } = options.extraPrices;

  if (unread.length > 0) {
    notices.push({
      level: LEVELS.NOTE,
      text: `Cannot read these extra model prices: ${unread.join(", ")}. Write each as model=input/output/cacheRead.`,
    });
  }

  return notices;
};

const budgetTextOf = (requestsLeft: number): string => {
  if (requestsLeft === 0) {
    return `${NEXT_PROMPT_LEAD}${COMPACT_FIRST_TEXT}`;
  }

  return `${NEXT_PROMPT_BUDGET_LEAD}${formatRequests(requestsLeft)} · ${COMPACT_IF_MORE_TEXT}`;
};

const budgetPartOf = (budget: MayBeNull<Budget>, level: Level, isCompacting: boolean): MayBeNull<Note> => {
  if (isCompacting) {
    return {
      level: LEVELS.NOTE,
      text: COMPACTING_TEXT,
    };
  }

  if (budget === null || budget.overspendDollars > 0) {
    return null;
  }

  if (budget.requestsLeft === null) {
    return {
      level: LEVELS.NOTE,
      text: NO_COMPACT_NEEDED_TEXT,
    };
  }

  return {
    level,
    text: budgetTextOf(budget.requestsLeft),
  };
};

const overspendOf = (budget: MayBeNull<Budget>, isCompacting: boolean): MayBeNull<Note> => {
  if (isCompacting || budget === null || budget.overspendDollars <= 0) {
    return null;
  }

  return {
    level: LEVELS.PAST,
    text: `overspent ${formatDollars(budget.overspendDollars)}`,
  };
};

const canCompactNow = ({ isCompacting, checkStatus }: Snapshot, isWorking: boolean): boolean => {
  return !isCompacting && !isWorking && checkStatus === CHECK_STATUSES.IDLE;
};

const buttonsOf = (budget: MayBeNull<Budget>, snapshot: Snapshot, isWorking: boolean): BandButton[] => {
  if (!canCompactNow(snapshot, isWorking) || budget?.requestsLeft !== 0) {
    return [];
  }

  return [
    {
      action: BAND_ACTIONS.COMPACT_NOW,
      label: COMPACT_NOW_LABEL,
      isMain: true,
    },
  ];
};

const questionOf = ({ isQuestionShown, settings, checkStatus }: Snapshot): MayBeNull<BandQuestion> => {
  if (checkStatus === CHECK_STATUSES.CHECKING) {
    return {
      text: CHECKING_TEXT,
      buttons: [],
    };
  }

  if (checkStatus === CHECK_STATUSES.ASKING) {
    return {
      text: ASKING_TEXT,
      buttons: [
        {
          action: BAND_ACTIONS.COMPACT_THEN_SEND,
          label: COMPACT_THEN_SEND_LABEL,
          isMain: true,
        },
        {
          action: BAND_ACTIONS.SEND_AS_IS,
          label: SEND_AS_IS_LABEL,
          isMain: false,
        },
      ],
    };
  }

  if (!isQuestionShown || settings.mode !== null) {
    return null;
  }

  return {
    text: AUTO_COMPACT_NOTICE,
    buttons: MODE_ACTIONS_NAMES.map((action) => ({
      action,
      label: MODE_LABELS[MODE_BY_ACTION[action]],
      isMain: false,
    })),
  };
};

export const readBandView = (snapshot: Snapshot, isWorking: boolean): MayBeNull<BandView> => {
  const { context, isCompacting } = snapshot;
  const { tokens, window, isEstimated } = context;

  if (window <= 0) {
    return null;
  }

  const price = findPrice(snapshot.model, tokens, snapshot.options.extraPrices.prices);
  const budget = readBudget(snapshot);
  const level = levelFor(budget, context, largePromptSize(snapshot.recentRequestCounts));
  const cost = price === undefined
    ? null
    : {
      level: LEVELS.NOTE,
      text: `${formatDollars(readDollars(tokens, price))}/req`,
    };
  const size = markedIf(isEstimated, formatTokens(tokens));
  const cache = shownCacheOf(snapshot);
  const isBudgetHidden = !isCompacting && isCacheExpired(cache, snapshot.now);

  return {
    level,
    share: Math.min(1, tokens / window),
    figure: `${size} of ${formatTokens(window)} · ${percentOf(tokens, window)}%`,
    cache: cacheStatusOf(cache, snapshot.now, snapshot.isCacheMeasured),
    cost,
    budget: isBudgetHidden
      ? null
      : budgetPartOf(budget, level, isCompacting),
    overspend: isBudgetHidden
      ? null
      : overspendOf(budget, isCompacting),
    buttons: buttonsOf(budget, snapshot, isWorking),
    notices: noticesOf(snapshot, price, budget, isWorking),
    question: questionOf(snapshot),
  };
};

const joinedOf = (parts: MayBeUndefined<string>[]): string => {
  return parts.filter((part) => part !== undefined).join(" · ");
};

const rebuildTextOf = (rebuildCost: string, isCold: boolean): string => {
  return isCold
    ? `the next prompt rebuilds it for ${rebuildCost}`
    : `rebuild if cold ${rebuildCost}`;
};

const cacheRowOf = (snapshot: Snapshot, price: MayBeUndefined<ModelPrice>): MayBeNull<DetailsRow> => {
  const { now, isCacheMeasured, context } = snapshot;
  const cache = shownCacheOf(snapshot);
  const status = cacheStatusOf(cache, now, isCacheMeasured);

  if (cache === null || status === null) {
    return null;
  }

  const timeLeft = timeLeftMs(cache, now);
  const isCold = isCacheCold(cache, timeLeft);
  const state = isCold
    ? "expired"
    : "warm";
  const expiry = isCold || timeLeft === null
    ? undefined
    : `expires in ${markedIf(!isCacheMeasured, formatMinutes(timeLeft))}`;
  const rebuild = price === undefined
    ? undefined
    : rebuildTextOf(formatDollars(writeDollars(context.tokens, price, cache.lifetime)), isCold);
  const stateText = expiry === undefined
    ? state
    : `${state}, ${expiry}`;

  return {
    label: DETAILS_ROW_LABELS.CACHE,
    text: `${LEVEL_DOT} ${joinedOf([stateText, rebuild])}`,
    level: status.level,
    card: {
      figure: state,
      unit: "",
      detail: joinedOf([expiry, rebuild]),
    },
  };
};

const nowRowOf = (
  tokens: number,
  price: MayBeUndefined<ModelPrice>,
  budget: MayBeNull<Budget>,
): MayBeNull<DetailsRow> => {
  if (price === undefined) {
    return null;
  }

  const figure = formatDollars(readDollars(tokens, price));
  const hasSaving = budget !== null && budget.extraPerRequestDollars > 0;
  const saving = hasSaving
    ? `→ ${formatDollars(budget.perRequestAfterDollars)} after a compact`
    : "";
  const perRequest = `${figure} per request`;

  return {
    label: DETAILS_ROW_LABELS.NOW,
    text: hasSaving
      ? `${perRequest} ${saving}`
      : perRequest,
    level: LEVELS.NOTE,
    card: {
      figure,
      unit: "per request",
      detail: saving,
    },
  };
};

const countStartTextOf = (sizeAfterTokens: number): string => {
  return `the count starts near ${formatTokens(sizeAfterTokens)}`;
};

const budgetCardOf = ({ requestsLeft, overspendDollars }: Budget, detail: string): CardText => {
  if (overspendDollars > 0) {
    return {
      figure: formatDollars(overspendDollars),
      unit: "overspent",
      detail,
    };
  }

  if (requestsLeft === null) {
    return {
      figure: NOT_NEEDED_TEXT,
      unit: "",
      detail,
    };
  }

  if (requestsLeft === 0) {
    return {
      figure: String(requestsLeft),
      unit: `${requestsWordOf(requestsLeft)} for your next prompt · ${COMPACT_FIRST_TEXT}`,
      detail,
    };
  }

  return {
    figure: `~${requestsLeft}`,
    unit: `${requestsWordOf(requestsLeft)} for your next prompt · ${COMPACT_IF_MORE_TEXT}`,
    detail,
  };
};

const budgetRowOf = (
  band: BandView,
  budget: MayBeNull<Budget>,
  isCompacting: boolean,
  tokens: number,
): MayBeNull<DetailsRow> => {
  const lead = band.budget ?? band.overspend;

  if (isCompacting && lead !== null) {
    return {
      label: DETAILS_ROW_LABELS.BUDGET,
      text: lead.text,
      level: lead.level,
      card: {
        figure: COMPACTING_TEXT,
        unit: "",
        detail: "",
      },
    };
  }

  if (budget === null) {
    return null;
  }

  if (lead === null) {
    return null;
  }

  if (budget.requestsLeft === null) {
    const countStart = countStartTextOf(budget.sizeAfterTokens);

    return {
      label: DETAILS_ROW_LABELS.BUDGET,
      text: `${lead.text} · ${countStart}`,
      level: band.level,
      card: budgetCardOf(budget, countStart),
    };
  }

  const compactCost = `a compact costs ${formatDollars(budget.compactCostDollars)}`;
  const carried = `carried so far ${formatDollars(budget.carriedDollars)}`;
  const sizeNote = `at ${formatTokens(tokens)}, less as the chat grows`;
  const costs = budget.requestsLeft > 0
    ? [sizeNote, compactCost, carried].join(" · ")
    : [compactCost, carried].join(" · ");

  return {
    label: DETAILS_ROW_LABELS.BUDGET,
    text: `${lead.text} · ${costs}`,
    level: band.level,
    card: budgetCardOf(budget, costs),
  };
};

const headingOf = ({ model, cache }: Snapshot): string => {
  const parts: string[] = [];

  if (model !== null) {
    parts.push(model.replace(MODEL_VENDOR_PREFIX, ""));
  }

  if (cache !== null) {
    parts.push(`${cache.lifetime} cache`);
  }

  return parts.join(" · ");
};

const promptRowsOf = (promptLog: PromptRecord[]): PromptRow[] => {
  const rows = promptLog.map((prompt, index) => {
    const isTyped = prompt.text !== "";

    return {
      serial: String(index + 1),
      text: isTyped
        ? prompt.text
        : NO_PROMPT_TEXT,
      isTyped,
      requests: String(prompt.requests),
      dollars: formatDollars(prompt.dollars),
    };
  });

  return rows.reverse();
};

const checksTextOf = ({ checks, checkCount, checkDollars }: Tracking): string => {
  const typicalWait = typicalWaitMs(checks);
  const parts = [String(checkCount)];

  if (typicalWait !== null) {
    parts.push(`typical wait ${formatSeconds(typicalWait)}`);
  }

  parts.push(formatDollars(checkDollars));

  return parts.join(" · ");
};

const savedTextOf = (tracking: Tracking): string => {
  const net = formatSignedDollars(netSavedDollars(tracking));

  return `${net} this chat · ${formatCompactions(tracking.compactionCount)}`;
};

const trackingRowsOf = (tracking: Tracking): TrackingRow[] => {
  const rows: TrackingRow[] = [];
  const error = estimateError(tracking.checks);

  if (tracking.compactionCount > 0) {
    rows.push({
      label: TRACKING_ROW_LABELS.SAVED,
      text: savedTextOf(tracking),
    });
  }

  if (tracking.checkCount > 0) {
    rows.push({
      label: TRACKING_ROW_LABELS.CHECKS,
      text: checksTextOf(tracking),
    });
  }

  if (error !== null) {
    rows.push({
      label: TRACKING_ROW_LABELS.ESTIMATE,
      text: `estimate off by ${formatRequests(error)} on average`,
    });
  }

  return rows;
};

const modeSettingOf = ({ mode }: ModSettings): SettingView => {
  return {
    label: MODE_SETTING_LABEL,
    options: MODE_ACTIONS_NAMES.map((action) => ({
      value: action,
      label: MODE_LABELS[MODE_BY_ACTION[action]],
      mark: MODE_BY_ACTION[action] === mode
        ? CHOSEN_MARK
        : NOT_CHOSEN_MARK,
      hotkey: MODE_HOTKEYS[action],
    })),
    chosen: MODE_ACTIONS_NAMES.find((action) => MODE_BY_ACTION[action] === mode) ?? null,
  };
};

const idleSettingOf = ({ isIdleCompactOn }: ModSettings): SettingView => {
  return {
    label: IDLE_SETTING_LABEL,
    options: [
      {
        value: DETAILS_ACTIONS.TOGGLE_IDLE,
        label: IDLE_SETTING_TEXT,
        mark: isIdleCompactOn
          ? CHECKED_MARK
          : UNCHECKED_MARK,
        hotkey: IDLE_HOTKEY,
      },
    ],
    chosen: isIdleCompactOn
      ? DETAILS_ACTIONS.TOGGLE_IDLE
      : null,
  };
};

const contextCardOf = ({ tokens, window, isEstimated }: ContextReading): CardText => {
  return {
    figure: `${percentOf(tokens, window)}%`,
    unit: "",
    detail: `${markedIf(isEstimated, formatTokens(tokens))} of ${formatTokens(window)}`,
  };
};

const compactButtonOf = (snapshot: Snapshot): MayBeNull<PaneButton> => {
  if (!canCompactNow(snapshot, snapshot.isTurnRunning)) {
    return null;
  }

  return {
    action: DETAILS_ACTIONS.COMPACT_NOW,
    label: COMPACT_NOW_LABEL,
  };
};

export const readDetailsView = (snapshot: Snapshot): DetailsView => {
  const band = readBandView(snapshot, snapshot.isTurnRunning);
  const heading = headingOf(snapshot);
  const prompts = promptRowsOf(snapshot.promptLog);
  const chart = readCostChart(snapshot.promptLog);
  const tracking = trackingRowsOf(snapshot.tracking);
  const settings = [modeSettingOf(snapshot.settings), idleSettingOf(snapshot.settings)];

  if (band === null) {
    return {
      heading,
      rows: [],
      compact: null,
      chart,
      prompts,
      tracking,
      settings,
    };
  }

  const { context } = snapshot;
  const price = findPrice(snapshot.model, context.tokens, snapshot.options.extraPrices.prices);
  const budget = readBudget(snapshot);
  const rows = [
    cacheRowOf(snapshot, price),
    {
      label: DETAILS_ROW_LABELS.CONTEXT,
      text: band.figure,
      level: band.level,
      share: band.share,
      card: contextCardOf(context),
    },
    nowRowOf(context.tokens, price, budget),
    budgetRowOf(band, budget, snapshot.isCompacting, context.tokens),
  ];

  return {
    heading,
    rows: rows.filter((row) => row !== null),
    compact: compactButtonOf(snapshot),
    chart,
    prompts,
    tracking,
    settings,
  };
};

export const levelColorsOf = (surface: RenderSurface): LevelColors => {
  return surface === SURFACES.TERMINAL
    ? TERMINAL_LEVEL_COLORS
    : LEVEL_COLORS;
};

export const rowGapOf = (surface: RenderSurface): MayBeUndefined<Space> => {
  return surface === SURFACES.TERMINAL
    ? undefined
    : ROW_GAP;
};

export const tightRowGapOf = (surface: RenderSurface): MayBeUndefined<Space> => {
  return surface === SURFACES.TERMINAL
    ? undefined
    : TIGHT_ROW_GAP;
};

export const quietTextOf = (surface: RenderSurface): QuietText => {
  return surface === SURFACES.TERMINAL
    ? { dimColor: true }
    : { color: QUIET_COLOR };
};
