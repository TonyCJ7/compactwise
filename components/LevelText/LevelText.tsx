import type { ElementTable, RenderElement, RenderSurface } from "claude-code";

import { LEVEL_DOT, LEVELS, SURFACES } from "../../constants/view.constants";
import type { LevelColors, Note } from "../../types/view.types";

type LevelTextProps = {
  elements: ElementTable;
  surface: RenderSurface;
  colors: LevelColors;
  note: Note;
  isBold?: boolean;
};

export const LevelText = ({ elements, surface, colors, note, isBold = false }: LevelTextProps): RenderElement => {
  const { Text } = elements;
  const weight = isBold
    ? "bold"
    : undefined;

  if (surface === SURFACES.TERMINAL) {
    return (
      <Text size="caption" tabular weight={weight} color={colors[note.level]}>
        {note.text}
      </Text>
    );
  }

  if (note.level === LEVELS.NOTE) {
    return (
      <Text size="caption" tabular weight={weight}>
        {note.text}
      </Text>
    );
  }

  return (
    <Text size="caption" tabular weight={weight}>
      <Text color={colors[note.level]}>
        {`${LEVEL_DOT} `}
      </Text>
      {note.text}
    </Text>
  );
};
