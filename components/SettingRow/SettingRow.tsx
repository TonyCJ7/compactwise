import type { ElementTable, RenderElement, RenderSurface } from "claude-code";

import {
  CHECKBOX_ALTS,
  CHECKBOX_OFF_SVG,
  CHECKBOX_ON_SVG,
  CHECKBOX_PX,
  NOT_CHOSEN_OPTION,
  SURFACES,
} from "../../constants/view.constants";
import type { MayBeNull } from "../../types/state.types";
import type { DetailsAction, SettingOption } from "../../types/view.types";
import { quietTextOf, rowGapOf } from "../../utils/view.utils";
import { ActionButton } from "../ActionButton";

type SettingRowProps = {
  elements: ElementTable;
  surface: RenderSurface;
  label: string;
  options: SettingOption[];
  chosen: MayBeNull<DetailsAction>;
  onSelect: (value: DetailsAction) => void;
};

const LABEL_COLUMNS = 14;
const OPTION_GAP = 2;

export const SettingRow = ({
  elements,
  surface,
  label,
  options,
  chosen,
  onSelect,
}: SettingRowProps): RenderElement => {
  const { Box, Button, Select, Text } = elements;
  const isTerminal = surface === SURFACES.TERMINAL;
  const choices = options.map((option) => ({
    value: option.value,
    label: option.label,
  }));
  const selectOptions = chosen === null
    ? [NOT_CHOSEN_OPTION, ...choices]
    : choices;
  const pick = (value: string): void => {
    const option = options.find((candidate) => candidate.value === value);

    if (option !== undefined) {
      onSelect(option.value);
    }
  };
  const isSwitch = options.length === 1;
  const optionOf = (option: SettingOption): RenderElement => {
    if (!isTerminal && "Svg" in elements) {
      const isOn = option.value === chosen;
      const state = isOn
        ? CHECKBOX_ALTS.ON
        : CHECKBOX_ALTS.OFF;

      return (
        <Box flexWrap="nowrap" columnGap={1} alignItems="center">
          <elements.Svg
            source={isOn
              ? CHECKBOX_ON_SVG
              : CHECKBOX_OFF_SVG}
            alt={`${label} is ${state}`}
            width={CHECKBOX_PX}
            height={CHECKBOX_PX}
          />
          <ActionButton
            elements={elements}
            surface={surface}
            label={option.label}
            id={option.value}
            hasStartFocus={false}
            onPress={() => onSelect(option.value)}
          />
        </Box>
      );
    }

    if (!isTerminal) {
      return (
        <ActionButton
          elements={elements}
          surface={surface}
          label={`${option.mark} ${option.label}`}
          id={option.value}
          hasStartFocus={false}
          onPress={() => onSelect(option.value)}
        />
      );
    }

    if (option.value === chosen && !isSwitch) {
      return (
        <ActionButton
          elements={elements}
          surface={surface}
          label={option.label}
          id={option.value}
          hotkey={option.hotkey}
          isMain
          hasStartFocus={false}
          onPress={() => onSelect(option.value)}
        />
      );
    }

    return (
      <Button
        key={option.value}
        label={isSwitch
          ? `${option.mark} ${option.label}`
          : option.label}
        plain
        hotkey={option.hotkey}
        onPress={() => onSelect(option.value)}
      />
    );
  };

  return (
    <Box flexWrap="nowrap" columnGap={1}>
      <Box width={LABEL_COLUMNS} flexShrink={0}>
        <Text {...quietTextOf(surface)}>
          {label}
        </Text>
      </Box>
      <Box flexGrow={1} minWidth={0} flexWrap="wrap" columnGap={OPTION_GAP} rowGap={rowGapOf(surface)}>
        {!isTerminal && !isSwitch
          ? (
            <Select
              key={label}
              options={selectOptions}
              value={chosen ?? NOT_CHOSEN_OPTION.value}
              onSelect={pick}
            />
          )
          : options.map(optionOf)}
      </Box>
    </Box>
  );
};
