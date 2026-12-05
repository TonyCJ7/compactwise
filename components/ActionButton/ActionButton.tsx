import type { ElementTable, RenderElement, RenderSurface } from "claude-code";

import { SURFACES } from "../../constants/view.constants";

type ActionButtonProps = {
  elements: ElementTable;
  surface: RenderSurface;
  label: string;
  onPress: () => void;
};

export const ActionButton = ({ elements, surface, label, onPress }: ActionButtonProps): RenderElement => {
  const { Button, Text } = elements;

  if (surface === SURFACES.TERMINAL) {
    return <Button key={label} label={label} autoFocus onPress={onPress} />;
  }

  return (
    <Button key={label} plain onPress={onPress}>
      <Text size="caption">
        {label}
      </Text>
    </Button>
  );
};
