import type { ElementTable, RenderElement } from "claude-code";

import { NO_PROMPTS_TEXT, PROMPTS_HEADING } from "../../constants/view.constants";
import type { PromptRow } from "../../types/view.types";

type PromptTableProps = {
  elements: ElementTable;
  prompts: PromptRow[];
};

const SERIAL_COLUMNS = 3;
const REQUESTS_COLUMNS = 8;
const COST_COLUMNS = 11;

export const PromptTable = ({ elements, prompts }: PromptTableProps): RenderElement => {
  const { Box, Text } = elements;

  if (prompts.length === 0) {
    return (
      <Text dimColor>
        {NO_PROMPTS_TEXT}
      </Text>
    );
  }

  return (
    <Box flexDirection="column">
      <Box columnGap={2}>
        <Box flexGrow={1} minWidth={0}>
          <Text weight="bold">
            {PROMPTS_HEADING}
          </Text>
        </Box>
        <Box width={REQUESTS_COLUMNS} flexShrink={0} justifyContent="flex-end">
          <Text dimColor>
            requests
          </Text>
        </Box>
        <Box width={COST_COLUMNS} flexShrink={0} justifyContent="flex-end">
          <Text dimColor>
            cost
          </Text>
        </Box>
      </Box>
      {prompts.map((prompt) => (
        <Box columnGap={2}>
          <Box width={SERIAL_COLUMNS} flexShrink={0} justifyContent="flex-end">
            <Text tabular dimColor>
              {prompt.serial}
            </Text>
          </Box>
          <Box flexGrow={1} minWidth={0}>
            <Text wrap="truncate-end" dimColor={!prompt.isTyped}>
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
      ))}
    </Box>
  );
};
