import type { ElementTable, RenderElement, RenderSurface } from "claude-code";

import { ContextBar } from "../../components/ContextBar";
import { PromptTable } from "../../components/PromptTable";
import { SettingRow } from "../../components/SettingRow";
import { DETAILS_PANE_TITLE, TRACKING_LABEL_COLUMNS } from "../../constants/view.constants";
import type { DetailsAction, DetailsView } from "../../types/view.types";
import { levelColorsOf } from "../../utils/view.utils";

type DetailsPaneProps = {
  elements: ElementTable;
  surface: RenderSurface;
  view: DetailsView;
  onAction: (action: DetailsAction) => void;
};

const LABEL_COLUMNS = 8;
const HEADING_GAP = 3;
const SECTION_GAP = 1;

export const DetailsPane = ({ elements, surface, view, onAction }: DetailsPaneProps): RenderElement => {
  const { Box, Text } = elements;
  const colors = levelColorsOf(surface);

  return (
    <Box flexDirection="column" rowGap={SECTION_GAP}>
      <Box flexWrap="wrap" columnGap={HEADING_GAP}>
        <Text weight="bold">
          {DETAILS_PANE_TITLE}
        </Text>
        {view.heading === ""
          ? null
          : (
            <Text dimColor>
              {view.heading}
            </Text>
          )}
      </Box>
      {view.rows.length === 0
        ? null
        : (
          <Box flexDirection="column">
            {view.rows.map((row) => (
              <Box columnGap={1}>
                <Box width={LABEL_COLUMNS} flexShrink={0}>
                  <Text dimColor>
                    {row.label}
                  </Text>
                </Box>
                <Box flexGrow={1} minWidth={0}>
                  {row.share === undefined
                    ? (
                      <Text color={colors[row.level]}>
                        {row.text}
                      </Text>
                    )
                    : (
                      <ContextBar
                        elements={elements}
                        surface={surface}
                        colors={colors}
                        share={row.share}
                        level={row.level}
                        figure={row.text}
                      />
                    )}
                </Box>
              </Box>
            ))}
          </Box>
        )}
      <PromptTable elements={elements} prompts={view.prompts} />
      {view.tracking.length === 0
        ? null
        : (
          <Box flexDirection="column">
            {view.tracking.map((row) => (
              <Box columnGap={1}>
                <Box width={TRACKING_LABEL_COLUMNS} flexShrink={0}>
                  <Text dimColor>
                    {row.label}
                  </Text>
                </Box>
                <Box flexGrow={1} minWidth={0}>
                  <Text>
                    {row.text}
                  </Text>
                </Box>
              </Box>
            ))}
          </Box>
        )}
      <Box flexDirection="column">
        {view.settings.map((setting) => (
          <SettingRow
            elements={elements}
            surface={surface}
            label={setting.label}
            options={setting.options}
            onSelect={onAction}
          />
        ))}
      </Box>
    </Box>
  );
};
