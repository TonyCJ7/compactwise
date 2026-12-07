import type { ElementTable, RenderElement, RenderSurface } from "claude-code";

import { ActionButton } from "../../components/ActionButton";
import { CacheStatus } from "../../components/CacheStatus";
import { ContextBar } from "../../components/ContextBar";
import { LevelText } from "../../components/LevelText";
import {
  ACCENT_COLOR,
  BAND_ACTIONS,
  BAND_COLUMN_GAP,
  DETAILS_LABEL,
  LEVELS,
  QUIET_COLOR,
  SURFACES,
} from "../../constants/view.constants";
import type { BandAction, BandView } from "../../types/view.types";
import { levelColorsOf, rowGapOf } from "../../utils/view.utils";

type BandProps = {
  elements: ElementTable;
  surface: RenderSurface;
  view: BandView;
  onAction: (action: BandAction) => void;
};

export const Band = ({ elements, surface, view, onAction }: BandProps): RenderElement => {
  const { Box, Text } = elements;
  const colors = levelColorsOf(surface);
  const rowGap = rowGapOf(surface);
  const isTerminal = surface === SURFACES.TERMINAL;
  const questionColor = isTerminal
    ? colors[LEVELS.NOTE]
    : QUIET_COLOR;
  const band = (
    <Box flexDirection="column" rowGap={rowGap}>
      <Box flexWrap="wrap" columnGap={BAND_COLUMN_GAP} rowGap={rowGap}>
        {view.cache === null
          ? null
          : <CacheStatus elements={elements} surface={surface} colors={colors} note={view.cache} />}
        <ContextBar
          elements={elements}
          surface={surface}
          colors={colors}
          share={view.share}
          level={view.level}
          figure={view.figure}
        />
        {view.cost === null
          ? null
          : <LevelText elements={elements} surface={surface} colors={colors} note={view.cost} />}
        {view.budget === null
          ? null
          : <LevelText elements={elements} surface={surface} colors={colors} note={view.budget} />}
        <ActionButton
          elements={elements}
          surface={surface}
          label={DETAILS_LABEL}
          onPress={() => onAction(BAND_ACTIONS.DETAILS)}
        />
      </Box>
      {view.overspend === null && view.buttons.length === 0
        ? null
        : (
          <Box flexWrap="wrap" columnGap={1} rowGap={rowGap}>
            {view.overspend === null
              ? null
              : <LevelText elements={elements} surface={surface} colors={colors} note={view.overspend} />}
            {view.buttons.map((button) => (
              <ActionButton
                elements={elements}
                surface={surface}
                label={button.label}
                isMain={button.isMain}
                onPress={() => onAction(button.action)}
              />
            ))}
          </Box>
        )}
      {view.notices.map((notice) => (
        <LevelText elements={elements} surface={surface} colors={colors} note={notice} isBold />
      ))}
      {view.question === null
        ? null
        : [
          <Text size="caption" color={questionColor}>
            {view.question.text}
          </Text>,
          view.question.buttons.length === 0
            ? null
            : (
              <Box flexWrap="wrap" columnGap={1} rowGap={rowGap}>
                {view.question.buttons.map((button) => (
                  <ActionButton
                    elements={elements}
                    surface={surface}
                    label={button.label}
                    isMain={button.isMain}
                    onPress={() => onAction(button.action)}
                  />
                ))}
              </Box>
            ),
        ]}
    </Box>
  );

  if (!isTerminal) {
    return band;
  }

  return (
    <Box borderStyle="round" borderColor={ACCENT_COLOR} paddingX={1}>
      {band}
    </Box>
  );
};
