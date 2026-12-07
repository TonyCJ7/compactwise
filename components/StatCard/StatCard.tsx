import type { ElementTable, RenderElement, RenderSurface } from "claude-code";

import { CARD_MIN_WIDTH } from "../../constants/view.constants";
import type { DetailsRow, LevelColors } from "../../types/view.types";
import { quietTextOf } from "../../utils/view.utils";
import { ContextBar } from "../ContextBar";
import { LevelText } from "../LevelText";

type StatCardProps = {
  elements: ElementTable;
  surface: RenderSurface;
  colors: LevelColors;
  row: DetailsRow;
};

export const StatCard = ({ elements, surface, colors, row }: StatCardProps): RenderElement => {
  const { Box, Text } = elements;
  const quiet = quietTextOf(surface);
  const { figure, unit, detail } = row.card;

  return (
    <Box flexDirection="column" borderStyle="round" paddingX={1} flexGrow={1} minWidth={CARD_MIN_WIDTH}>
      <Text {...quiet}>
        {row.label}
      </Text>
      <Box flexWrap="wrap" columnGap={1}>
        {row.share === undefined
          ? (
            <LevelText
              elements={elements}
              surface={surface}
              colors={colors}
              note={{ level: row.level, text: figure }}
              isBold
            />
          )
          : (
            <Text weight="bold">
              {figure}
            </Text>
          )}
        {unit === ""
          ? null
          : (
            <Text {...quiet}>
              {unit}
            </Text>
          )}
      </Box>
      {row.share === undefined
        ? null
        : (
          <ContextBar
            elements={elements}
            surface={surface}
            colors={colors}
            share={row.share}
            level={row.level}
            figure={row.text}
            isFigureShown={false}
          />
        )}
      {detail === ""
        ? null
        : (
          <Text {...quiet}>
            {detail}
          </Text>
        )}
    </Box>
  );
};
