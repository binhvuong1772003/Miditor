import type { NewNodeOverrides } from "@miditor/core";
import type { ReactNode } from "react";

export type DragAnchor = { x: number; y: number };
export type DragPreviewBounds = { left: number; top: number; width: number; height: number };
export type DragPreviewOptions = {
  preview?: ReactNode;
  source?: HTMLElement;
  overrides?: NewNodeOverrides;
};
