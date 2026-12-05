import type { ElementTable, RenderElement } from "claude-code";

import type { LevelColors, Note } from "../../types/view.types";

type BudgetLineProps = {
  elements: ElementTable;
  colors: LevelColors;
  note: Note;
};

export const BudgetLine = ({ elements, colors, note }: BudgetLineProps): RenderElement => {
  const { Text } = elements;

  return (
    <Text size="caption" tabular color={colors[note.level]}>
      {note.text}
    </Text>
  );
};
