import type { ElementTable, RenderElement, RenderSurface } from "claude-code";

import { SURFACES } from "../../constants/view.constants";
import type { MayBeUndefined } from "../../types/common.types";

type ActionButtonProps = {
  elements: ElementTable;
  surface: RenderSurface;
  label: string;
  id?: string;
  hotkey?: string;
  isMain?: boolean;
  hasStartFocus?: boolean;
  onPress: () => void;
};

// The terminal draws a key only on a plain button, so these carry their key in their label.
const terminalLabelOf = (label: string, hotkey: MayBeUndefined<string>): string => {
  return hotkey === undefined
    ? label
    : `${label} (${hotkey})`;
};

export const ActionButton = ({
  elements,
  surface,
  label,
  id = label,
  hotkey,
  isMain = false,
  hasStartFocus = true,
  onPress,
}: ActionButtonProps): RenderElement => {
  const { Button } = elements;

  if (surface !== SURFACES.TERMINAL) {
    return isMain
      ? <Button key={id} label={label} onPress={onPress} />
      : <Button key={id} label={label} dimColor onPress={onPress} />;
  }

  const variant = isMain
    ? "primary"
    : undefined;
  const terminalLabel = terminalLabelOf(label, hotkey);

  if (hasStartFocus) {
    return <Button key={id} label={terminalLabel} variant={variant} hotkey={hotkey} autoFocus onPress={onPress} />;
  }

  return <Button key={id} label={terminalLabel} variant={variant} hotkey={hotkey} onPress={onPress} />;
};
