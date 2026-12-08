import type { ElementTable, RenderElement, RenderSurface } from "claude-code";

import { ActionButton } from "../../components/ActionButton";
import { ContextBar } from "../../components/ContextBar";
import { CostChart } from "../../components/CostChart";
import { PaneHeader } from "../../components/PaneHeader";
import { PromptTable } from "../../components/PromptTable";
import { SettingRow } from "../../components/SettingRow";
import { StatCard } from "../../components/StatCard";
import {
  CARD_PADDING_ROWS,
  SECTION_GAP,
  SURFACES,
  TERMINAL_SECTION_GAP,
  TRACKING_LABEL_COLUMNS,
} from "../../constants/view.constants";
import type { DetailsAction, DetailsRow, DetailsView } from "../../types/view.types";
import { levelColorsOf, quietTextOf, rowGapOf } from "../../utils/view.utils";

type DetailsPaneProps = {
  elements: ElementTable;
  surface: RenderSurface;
  view: DetailsView;
  onAction: (action: DetailsAction) => void;
};

const LABEL_COLUMNS = 8;
const CARDS_PER_ROW = 2;

const cardRowsOf = (rows: DetailsRow[]): DetailsRow[][] => {
  return Array.from(
    { length: Math.ceil(rows.length / CARDS_PER_ROW) },
    (_, index) => rows.slice(index * CARDS_PER_ROW, (index + 1) * CARDS_PER_ROW),
  );
};

export const DetailsPane = ({ elements, surface, view, onAction }: DetailsPaneProps): RenderElement => {
  const { Box, Text } = elements;
  const colors = levelColorsOf(surface);
  const quiet = quietTextOf(surface);
  const rowGap = rowGapOf(surface);
  const isTerminal = surface === SURFACES.TERMINAL;
  const sectionGap = isTerminal
    ? TERMINAL_SECTION_GAP
    : SECTION_GAP;
  const terminalRows = (
    <Box flexDirection="column">
      {view.rows.map((row) => (
        <Box flexWrap="nowrap" columnGap={1}>
          <Box width={LABEL_COLUMNS} flexShrink={0}>
            <Text {...quiet}>
              {row.label}
            </Text>
          </Box>
          <Box flexGrow={1} minWidth={0}>
            {row.share === undefined
              ? (
                <Text color={colors[row.level]}>
                  {row.text}
                </Text>
              )
              : (
                <ContextBar
                  elements={elements}
                  surface={surface}
                  colors={colors}
                  share={row.share}
                  level={row.level}
                  figure={row.text}
                />
              )}
          </Box>
        </Box>
      ))}
    </Box>
  );
  const rows = isTerminal
    ? terminalRows
    : (
      <Box flexDirection="column" rowGap={rowGap}>
        {cardRowsOf(view.rows).map((pair) => (
          <Box flexWrap="wrap" columnGap={1} rowGap={rowGap}>
            {pair.map((row) => (
              <StatCard elements={elements} surface={surface} colors={colors} row={row} />
            ))}
          </Box>
        ))}
      </Box>
    );
  const trackingRows = (
    <Box flexDirection="column">
      {view.tracking.map((row) => (
        <Box flexWrap="nowrap" columnGap={1}>
          <Box width={TRACKING_LABEL_COLUMNS} flexShrink={0}>
            <Text {...quiet}>
              {row.label}
            </Text>
          </Box>
          <Box flexGrow={1} minWidth={0}>
            <Text>
              {row.text}
            </Text>
          </Box>
        </Box>
      ))}
    </Box>
  );

  const tracking = isTerminal
    ? trackingRows
    : (
      <Box flexDirection="column" borderStyle="round" paddingX={1} paddingY={CARD_PADDING_ROWS}>
        {trackingRows}
      </Box>
    );
  const { compact } = view;

  return (
    <Box flexDirection="column" rowGap={sectionGap}>
      <PaneHeader elements={elements} surface={surface} heading={view.heading} />
      {view.rows.length === 0
        ? null
        : rows}
      {compact === null
        ? null
        : (
          <Box>
            <ActionButton
              elements={elements}
              surface={surface}
              label={compact.label}
              id={compact.action}
              isMain
              hasStartFocus={false}
              onPress={() => onAction(compact.action)}
            />
          </Box>
        )}
      {view.chart === null
        ? null
        : <CostChart elements={elements} surface={surface} chart={view.chart} />}
      <PromptTable elements={elements} surface={surface} prompts={view.prompts} />
      {view.tracking.length === 0
        ? null
        : tracking}
      <Box flexDirection="column" rowGap={rowGap}>
        {view.settings.map((setting) => (
          <SettingRow
            elements={elements}
            surface={surface}
            label={setting.label}
            options={setting.options}
            chosen={setting.chosen}
            onSelect={onAction}
          />
        ))}
      </Box>
    </Box>
  );
};
