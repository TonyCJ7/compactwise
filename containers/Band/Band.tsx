import type { ElementTable, RenderElement, RenderSurface } from "claude-code";

import { ActionButton } from "../../components/ActionButton";
import { BudgetLine } from "../../components/BudgetLine";
import { CacheStatus } from "../../components/CacheStatus";
import { ContextBar } from "../../components/ContextBar";
import { BAND_ACTIONS, DETAILS_LABEL, LEVELS } from "../../constants/view.constants";
import type { BandAction, BandView } from "../../types/view.types";
import { levelColorsOf, rowGapOf } from "../../utils/view.utils";

type BandProps = {
  elements: ElementTable;
  surface: RenderSurface;
  view: BandView;
  onAction: (action: BandAction) => void;
};

const PART_SEPARATOR = "│";

export const Band = ({ elements, surface, view, onAction }: BandProps): RenderElement => {
  const { Box, Text } = elements;
  const colors = levelColorsOf(surface);
  const rowGap = rowGapOf(surface);
  const separator = (
    <Text dimColor>
      {PART_SEPARATOR}
    </Text>
  );

  return (
    <Box flexDirection="column" rowGap={rowGap}>
      <Box flexWrap="wrap" columnGap={1} rowGap={rowGap}>
        {view.cache === null
          ? null
          : [<CacheStatus elements={elements} colors={colors} note={view.cache} />, separator]}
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
          : [
            separator,
            <Text size="caption" tabular color={colors[view.cost.level]}>
              {view.cost.text}
            </Text>,
          ]}
        {view.budget === null
          ? null
          : [separator, <BudgetLine elements={elements} colors={colors} note={view.budget} />]}
        {separator}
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
              : <BudgetLine elements={elements} colors={colors} note={view.overspend} />}
            {view.buttons.map((button) => (
              <ActionButton
                elements={elements}
                surface={surface}
                label={button.label}
                onPress={() => onAction(button.action)}
              />
            ))}
          </Box>
        )}
      {view.notices.map((notice) => (
        <Text size="caption" weight="bold" color={colors[notice.level]}>
          {notice.text}
        </Text>
      ))}
      {view.question === null
        ? null
        : [
          <Text size="caption" color={colors[LEVELS.NOTE]}>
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
                    onPress={() => onAction(button.action)}
                  />
                ))}
              </Box>
            ),
        ]}
    </Box>
  );
};
