import type { ElementTable, RenderElement, RenderSurface } from "claude-code";

import { LOGO_MARK_ALT, LOGO_MARK_SVG, PANE_MARK_PX, TERMINAL_MARK } from "../../constants/logo.constants";
import { ACCENT_COLOR, SURFACES } from "../../constants/view.constants";
import { quietTextOf } from "../../utils/view.utils";

type PaneHeaderProps = {
  elements: ElementTable;
  surface: RenderSurface;
  heading: string;
};

const NAME_START = "Compact";
const NAME_END = "wise";
const HEADING_GAP = 3;

export const PaneHeader = ({ elements, surface, heading }: PaneHeaderProps): RenderElement => {
  const { Box, Text } = elements;
  const mark = surface !== SURFACES.TERMINAL && "Svg" in elements
    ? <elements.Svg source={LOGO_MARK_SVG} alt={LOGO_MARK_ALT} width={PANE_MARK_PX} height={PANE_MARK_PX} />
    : (
      <Text color={ACCENT_COLOR}>
        {TERMINAL_MARK}
      </Text>
    );

  return (
    <Box flexWrap="wrap" columnGap={HEADING_GAP} justifyContent="space-between" alignItems="center">
      <Box columnGap={1} alignItems="center">
        {mark}
        <Box>
          <Text weight="bold">
            {NAME_START}
          </Text>
          <Text weight="bold" color={ACCENT_COLOR}>
            {NAME_END}
          </Text>
        </Box>
      </Box>
      {heading === ""
        ? null
        : (
          <Text {...quietTextOf(surface)}>
            {heading}
          </Text>
        )}
    </Box>
  );
};
