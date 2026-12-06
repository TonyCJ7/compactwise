import type { RenderPropsOf, RenderSurface } from "claude-code";
import type { Mounted } from "claude-code/testing";

export type DetailsRenderProps = RenderPropsOf["Pane"];

export type MountedDetails = Mounted<RenderSurface, "Pane">;
