import type { ElementTable, RenderElement, RenderSurface } from "claude-code";

import { CHART_HEADING, CHART_LEGEND_MARK } from "../../constants/chart.constants";
import { SURFACES } from "../../constants/view.constants";
import type { CostChart as CostChartView } from "../../types/chart.types";
import { costChartAlt, costChartLines, costChartSvg } from "../../utils/chart.utils";
import { quietTextOf, rowGapOf } from "../../utils/view.utils";

type CostChartProps = {
  elements: ElementTable;
  surface: RenderSurface;
  chart: CostChartView;
};

const LEGEND_GAP = 2;

export const CostChart = ({ elements, surface, chart }: CostChartProps): RenderElement => {
  const { Box, Text } = elements;
  const quiet = quietTextOf(surface);
  const rowGap = rowGapOf(surface);
  const isImage = surface !== SURFACES.TERMINAL && "Svg" in elements;
  const heading = (
    <Box flexWrap="wrap" columnGap={1}>
      <Text weight="bold">
        {CHART_HEADING}
      </Text>
      <Text {...quiet}>
        {`${chart.period} · ${chart.total}`}
      </Text>
    </Box>
  );
  const graph = isImage
    ? <elements.Svg source={costChartSvg(chart)} alt={costChartAlt(chart)} />
    : (
      <Box flexDirection="column">
        {costChartLines(chart).map((line) => (
          <Box>
            <Text {...quiet}>
              {`${line.tick} `}
            </Text>
            {line.cells.map((cell) => (
              <Text color={cell.color ?? undefined}>
                {`${cell.text} `}
              </Text>
            ))}
          </Box>
        ))}
      </Box>
    );
  const legend = (
    <Box flexWrap="wrap" columnGap={LEGEND_GAP} rowGap={rowGap}>
      {chart.legend.map((entry) => (
        <Box columnGap={1}>
          <Text color={entry.color}>
            {CHART_LEGEND_MARK}
          </Text>
          <Text>
            {entry.label}
          </Text>
          {entry.percent === null
            ? null
            : (
              <Text {...quiet}>
                {`${entry.percent}%`}
              </Text>
            )}
        </Box>
      ))}
    </Box>
  );

  if (!isImage) {
    return (
      <Box flexDirection="column">
        {heading}
        {graph}
        {legend}
      </Box>
    );
  }

  return (
    <Box flexDirection="column" rowGap={rowGap}>
      {heading}
      <Box flexDirection="column" rowGap={rowGap} borderStyle="round" paddingX={1}>
        {graph}
        {legend}
      </Box>
    </Box>
  );
};
