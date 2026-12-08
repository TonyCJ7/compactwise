import type { ElementTable, RenderElement, RenderSurface } from "claude-code";

import { NO_PROMPTS_TEXT, PROMPTS_HEADING } from "../../constants/view.constants";
import type { PromptRow } from "../../types/view.types";
import { quietTextOf, tightRowGapOf } from "../../utils/view.utils";

type PromptTableProps = {
  elements: ElementTable;
  surface: RenderSurface;
  prompts: PromptRow[];
};

const SERIAL_COLUMNS = 3;
const REQUESTS_COLUMNS = 8;
const COST_COLUMNS = 11;

export const PromptTable = ({ elements, surface, prompts }: PromptTableProps): RenderElement => {
  const { Box, Text } = elements;
  const quiet = quietTextOf(surface);

  if (prompts.length === 0) {
    return (
      <Text {...quiet}>
        {NO_PROMPTS_TEXT}
      </Text>
    );
  }

  return (
    <Box flexDirection="column" rowGap={tightRowGapOf(surface)}>
      <Box flexWrap="nowrap" columnGap={2}>
        <Box flexGrow={1} minWidth={0}>
          <Text weight="bold">
            {PROMPTS_HEADING}
          </Text>
        </Box>
        <Box width={REQUESTS_COLUMNS} flexShrink={0} justifyContent="flex-end">
          <Text {...quiet}>
            requests
          </Text>
        </Box>
        <Box width={COST_COLUMNS} flexShrink={0} justifyContent="flex-end">
          <Text {...quiet}>
            cost
          </Text>
        </Box>
      </Box>
      {prompts.map((prompt) => {
        const promptStyle = prompt.isTyped
          ? {}
          : quiet;

        return (
          <Box flexWrap="nowrap" columnGap={2}>
            <Box width={SERIAL_COLUMNS} flexShrink={0} justifyContent="flex-end">
              <Text tabular {...quiet}>
                {prompt.serial}
              </Text>
            </Box>
            <Box flexGrow={1} minWidth={0}>
              <Text wrap="truncate-end" {...promptStyle}>
                {prompt.text}
              </Text>
            </Box>
            <Box width={REQUESTS_COLUMNS} flexShrink={0} justifyContent="flex-end">
              <Text tabular>
                {prompt.requests}
              </Text>
            </Box>
            <Box width={COST_COLUMNS} flexShrink={0} justifyContent="flex-end">
              <Text tabular>
                {prompt.dollars}
              </Text>
            </Box>
          </Box>
        );
      })}
    </Box>
  );
};
