import type { ElementTable, RenderElement, RenderSurface } from "claude-code";

import { SURFACES } from "../../constants/view.constants";

type ActionButtonProps = {
  elements: ElementTable;
  surface: RenderSurface;
  label: string;
  id?: string;
  hasStartFocus?: boolean;
  onPress: () => void;
};

export const ActionButton = ({
  elements,
  surface,
  label,
  id = label,
  hasStartFocus = true,
  onPress,
}: ActionButtonProps): RenderElement => {
  const { Button, Text } = elements;

  if (surface === SURFACES.TERMINAL && hasStartFocus) {
    return <Button key={id} label={label} autoFocus onPress={onPress} />;
  }

  if (surface === SURFACES.TERMINAL) {
    return <Button key={id} label={label} onPress={onPress} />;
  }

  return (
    <Button key={id} plain onPress={onPress}>
      <Text size="caption">
        {label}
      </Text>
    </Button>
  );
};
