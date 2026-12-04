import type { ElementTable, RenderElement, RenderSurface } from "claude-code";

import { CacheStatus } from "../../components/CacheStatus";
import { ContextBar } from "../../components/ContextBar";
import { SURFACES } from "../../constants/view.constants";
import type { BandView } from "../../types/view.types";
import { levelColorsOf } from "../../utils/view.utils";

type BandProps = {
  elements: ElementTable;
  surface: RenderSurface;
  view: BandView;
};

const PART_SEPARATOR = "│";
const ROW_GAP = "xs";

export const Band = ({ elements, surface, view }: BandProps): RenderElement => {
  const { Box, Text } = elements;
  const colors = levelColorsOf(surface);
  const rowGap = surface === SURFACES.TERMINAL
    ? undefined
    : ROW_GAP;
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
      </Box>
      {view.notices.map((notice) => (
        <Text size="caption" weight="bold" color={colors[notice.level]}>
          {notice.text}
        </Text>
      ))}
    </Box>
  );
};
