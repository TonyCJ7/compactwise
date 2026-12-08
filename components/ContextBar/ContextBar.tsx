import type { ElementTable, RenderElement, RenderSurface } from "claude-code";

import {
  BAR_BASE_COLUMNS,
  BAR_HEIGHT_PX,
  BAR_MAX_WIDTH_PX,
  BAR_RADIUS,
  BAR_TRACK_FILL,
  BAR_TRACK_OPACITY,
  BAR_VIEW_WIDTH,
  LEVEL_COLORS,
  SURFACES,
  TERMINAL_BAR_COLUMNS,
  TERMINAL_BAR_FULL_CELL,
  TERMINAL_BAR_PART_CELLS,
  TERMINAL_BAR_TRACK,
} from "../../constants/view.constants";
import type { Level, LevelColors } from "../../types/view.types";
import { rowGapOf } from "../../utils/view.utils";

type ContextBarProps = {
  elements: ElementTable;
  surface: RenderSurface;
  colors: LevelColors;
  share: number;
  level: Level;
  figure: string;
  isFigureShown?: boolean;
};

const PARTS_PER_CELL = TERMINAL_BAR_PART_CELLS.length;

const barCells = (share: number): string => {
  if (share <= 0) {
    return " ".repeat(TERMINAL_BAR_COLUMNS);
  }

  const parts = Math.max(1, Math.round(share * TERMINAL_BAR_COLUMNS * PARTS_PER_CELL));
  const fullCells = TERMINAL_BAR_FULL_CELL.repeat(Math.floor(parts / PARTS_PER_CELL));
  const partCell = TERMINAL_BAR_PART_CELLS[parts % PARTS_PER_CELL] ?? "";

  return `${fullCells}${partCell}`.padEnd(TERMINAL_BAR_COLUMNS).slice(0, TERMINAL_BAR_COLUMNS);
};

const barImage = (share: number, level: Level): string => {
  const size = `width="${BAR_MAX_WIDTH_PX}" height="${BAR_HEIGHT_PX}"`;
  const view = `viewBox="0 0 ${BAR_VIEW_WIDTH} ${BAR_HEIGHT_PX}" preserveAspectRatio="none"`;
  const track = `fill="${BAR_TRACK_FILL}" fill-opacity="${BAR_TRACK_OPACITY}"`;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" ${size} ${view}>`,
    `<rect width="100%" height="100%" rx="${BAR_RADIUS}" ${track}/>`,
    `<rect width="${(share * 100).toFixed(2)}%" height="100%" rx="${BAR_RADIUS}" fill="${LEVEL_COLORS[level]}"/>`,
    "</svg>",
  ].join("");
};

export const ContextBar = ({
  elements,
  surface,
  colors,
  share,
  level,
  figure,
  isFigureShown = true,
}: ContextBarProps): RenderElement => {
  const { Box, Text } = elements;

  // The terminal's table also holds `Svg` at run time (the engine completes every table), so the surface decides;
  // the `in` check only narrows the type.
  if (surface !== SURFACES.TERMINAL && "Svg" in elements) {
    const { Svg } = elements;

    return (
      <Box flexWrap="wrap" columnGap={1} rowGap={rowGapOf(surface)} alignItems="center">
        <Box flexGrow={1} width={BAR_BASE_COLUMNS} overflow="hidden">
          <Svg source={barImage(share, level)} alt={`Context ${figure}`} height={BAR_HEIGHT_PX} />
        </Box>
        {isFigureShown
          ? (
            <Text size="caption" tabular weight="bold">
              {figure}
            </Text>
          )
          : null}
      </Box>
    );
  }

  return (
    <Box flexWrap="wrap" columnGap={1}>
      <Text color={colors[level]} backgroundColor={TERMINAL_BAR_TRACK}>
        {barCells(share)}
      </Text>
      {isFigureShown
        ? (
          <Text weight="bold" color={colors[level]}>
            {figure}
          </Text>
        )
        : null}
    </Box>
  );
};
