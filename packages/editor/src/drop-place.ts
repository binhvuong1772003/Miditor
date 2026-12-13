import {
  boxFor,
  type FreeNode,
  inferBox,
  isFreeNode,
  type Rect,
  resolveRect,
  type TreeNode,
  withFreeBox,
} from "@miditor/core";

export interface DropAnchor {
  x: number;
  y: number;
}

/**
 * A new block moved so that its middle is at `point`, in px from the padding box of the block it goes
 * into (`container`). A block that fits is kept wholly inside; one that is bigger than the container
 * starts at its top left. The size and the kind of each anchor are the ones the block was made with.
 */
export function placeAt(
  node: FreeNode,
  container: { w: number; h: number },
  point: { x: number; y: number },
  anchor: { x: number; y: number } = { x: 0.5, y: 0.5 },
): FreeNode {
  const box = boxFor(node, "desktop");
  const rect = resolveRect(box, container);
  const clamp = (value: number, size: number, room: number) =>
    Math.round(Math.max(0, Math.min(value, room - size)));
  const next: Rect = {
    x: clamp(point.x - rect.w * anchor.x, rect.w, container.w),
    y: clamp(point.y - rect.h * anchor.y, rect.h, container.h),
    w: rect.w,
    h: rect.h,
  };
  return withFreeBox(node, inferBox(box, next, container));
}

/** The box round the free blocks of `nodes` in `container`, or `undefined` when none is free. */
function boundsOf(
  nodes: readonly TreeNode[],
  container: { w: number; h: number },
): Rect | undefined {
  const rects = nodes
    .filter(isFreeNode)
    .map((node) => resolveRect(boxFor(node, "desktop"), container));
  if (rects.length === 0) return undefined;
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  return {
    x,
    y,
    w: Math.max(...rects.map((r) => r.x + r.w)) - x,
    h: Math.max(...rects.map((r) => r.y + r.h)) - y,
  };
}

/**
 * Whether blocks may be pasted into a box of this size: smaller than it on both sides, taken
 * together. A box no bigger than they are is likely the one they were copied from, or its copy.
 */
export function fitsInside(
  nodes: readonly TreeNode[],
  container: { w: number; h: number },
): boolean {
  const bounds = boundsOf(nodes, container);
  return !bounds || (bounds.w < container.w && bounds.h < container.h);
}

/**
 * How far to move pasted blocks so that the middle of the free ones, taken together, is at `point`,
 * in px from the padding box of `container`. They keep their places to each other and stay inside
 * where they fit. `undefined` when none of them is placed freely.
 */
export function shiftTo(
  nodes: readonly TreeNode[],
  container: { w: number; h: number },
  point: { x: number; y: number },
): { x: number; y: number } | undefined {
  const bounds = boundsOf(nodes, container);
  if (!bounds) return undefined;
  const along = (start: number, size: number, at: number, room: number) =>
    Math.round(Math.max(0, Math.min(at - size / 2, room - size))) - start;
  return {
    x: along(bounds.x, bounds.w, point.x, container.w),
    y: along(bounds.y, bounds.h, point.y, container.h),
  };
}

/**
 * Where a pointer on the screen is inside an element, in the element's own px: the screen is `zoom`
 * times bigger than the element, and the element's border is not part of the padding box.
 */
export function localPoint(
  screen: { x: number; y: number },
  box: { left: number; top: number; clientLeft: number; clientTop: number },
  zoom: number,
): { x: number; y: number } {
  return {
    x: (screen.x - box.left) / zoom - box.clientLeft,
    y: (screen.y - box.top) / zoom - box.clientTop,
  };
}
