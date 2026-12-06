import type { ElementTable, RenderElement, RenderSurface } from "claude-code";

import type { DetailsAction, SettingOption } from "../../types/view.types";
import { rowGapOf } from "../../utils/view.utils";
import { ActionButton } from "../ActionButton";

type SettingRowProps = {
  elements: ElementTable;
  surface: RenderSurface;
  label: string;
  options: SettingOption[];
  onSelect: (value: DetailsAction) => void;
};

const LABEL_COLUMNS = 14;
const OPTION_GAP = 2;

export const SettingRow = ({ elements, surface, label, options, onSelect }: SettingRowProps): RenderElement => {
  const { Box, Text } = elements;

  return (
    <Box columnGap={1}>
      <Box width={LABEL_COLUMNS} flexShrink={0}>
        <Text dimColor>
          {label}
        </Text>
      </Box>
      <Box flexGrow={1} minWidth={0} flexWrap="wrap" columnGap={OPTION_GAP} rowGap={rowGapOf(surface)}>
        {options.map((option) => (
          <ActionButton
            elements={elements}
            surface={surface}
            label={`${option.mark} ${option.label}`}
            id={option.value}
            hasStartFocus={false}
            onPress={() => onSelect(option.value)}
          />
        ))}
      </Box>
    </Box>
  );
};
