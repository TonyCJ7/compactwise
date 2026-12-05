import type { ElementTable, RenderElement } from "claude-code";

import { CACHE_DOT } from "../../constants/view.constants";
import type { LevelColors, Note } from "../../types/view.types";

type CacheStatusProps = {
  elements: ElementTable;
  colors: LevelColors;
  note: Note;
};

export const CacheStatus = ({ elements, colors, note }: CacheStatusProps): RenderElement => {
  const { Text } = elements;

  return (
    <Text size="caption" color={colors[note.level]}>
      {`${CACHE_DOT} ${note.text}`}
    </Text>
  );
};
