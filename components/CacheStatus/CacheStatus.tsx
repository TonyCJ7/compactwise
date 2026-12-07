import type { ElementTable, RenderElement, RenderSurface } from "claude-code";

import { LEVEL_DOT, SURFACES } from "../../constants/view.constants";
import type { LevelColors, Note } from "../../types/view.types";

type CacheStatusProps = {
  elements: ElementTable;
  surface: RenderSurface;
  colors: LevelColors;
  note: Note;
};

export const CacheStatus = ({ elements, surface, colors, note }: CacheStatusProps): RenderElement => {
  const { Text } = elements;

  if (surface === SURFACES.TERMINAL) {
    return (
      <Text size="caption" color={colors[note.level]}>
        {`${LEVEL_DOT} ${note.text}`}
      </Text>
    );
  }

  return (
    <Text size="caption">
      <Text color={colors[note.level]}>
        {`${LEVEL_DOT} `}
      </Text>
      {note.text}
    </Text>
  );
};
