import {
  boxFor,
  type Container,
  canMove,
  drawsPhoneFlow,
  type FreeNode,
  findNode,
  isFreeNode,
  moveRect,
  type PageData,
  parentOf,
  type Rect,
  type Registry,
  resizeRotated,
  resolveRect,
  turnOf,
} from "@miditor/core";
import { useRef, useState } from "react";
import { type Gap, gapsAround } from "../gaps";
import { centreOf, rectAt, turnGroup } from "../group-math";
import { ancestorIds } from "../layer-tree";
import { drawnBox, freezeRoot } from "../phone-freeze";
import type { useDocumentCommands } from "../store";
import { onWindows } from "./client-rect";
import { firstAccepting } from "./drop-target";
import { elementOf } from "./element-of";
import { frameOfElement, pageUnit } from "./frames";
import type { ResizeResult, SelectionControls } from "./SelectionBox";
import type { DropCommit } from "./use-drop-commit";

/** The frame laid over several selected blocks (see `groupInfo` in the editor). */
export interface GroupInfo {
  placed: { node: FreeNode; rect: Rect; rotation: number }[];
  container: Container;
  pivot: { x: number; y: number };
}

export interface GesturesInput {
  /** Which block a drag would go into, and where a drop lands. */
  drop: DropCommit;
  workspace: HTMLElement | null;
  /** The element of the selected block. */
  block: HTMLElement | null;
  groupInfo: GroupInfo | null;
  data: PageData;
  registry: Registry;
  frame: "desktop" | "phone";
  zoom: number;
  selectedId: string | null;
  picked: readonly string[];
  hoverId: string | null;
  onPhone: boolean;
  documents: ReturnType<typeof useDocumentCommands>;
  /** Whether a block dragged over a block that can hold it goes into it (`EditorProps.nestOnDrop`). */
  nestOnDrop: boolean;
}

/**
 * The drags, resizes and turns of the selected blocks, and the hints they draw while they are on:
 * the distances to the neighbours, the block a drag would drop into. A gesture ends by storing the
 * boxes it ended in, once, through `documents`.
 */
export function useGestures({
  workspace,
  block,
  groupInfo,
  data,
  registry,
  frame,
  zoom,
  selectedId,
  picked,
  hoverId,
  onPhone,
  documents,
  drop,
  nestOnDrop,
}: GesturesInput) {
  // A drag of the selected blocks is on, from the press to the release.
  const [dragging, setDragging] = useState(false);
  // A press that just selected a block, still down: it goes on to drag the block once the box has it.
  const dragControls = useRef<SelectionControls | null>(null);
  // Whether the last press on the frame really moved or turned the blocks, or was only a click.
  const groupMoved = useRef(false);
  const pendingDrag = useRef<{ press: globalThis.PointerEvent; up: boolean } | null>(null);
  // The distances to what is next to the block being dragged, and where they are on the screen.
  const [measure, setMeasure] = useState<{
    gaps: Gap[];
    origin: { left: number; top: number; scale: number };
  } | null>(null);
  const groupGesture = useRef<{
    members: {
      node: FreeNode;
      rect: Rect;
      rotation: number;
      el: HTMLElement | null;
      transform: string;
    }[];
    container: Container;
    pivot: { x: number; y: number };
    /** Whether the gesture really moved or turned the blocks, for a plain press to tell from a drag. */
    changed: boolean;
  } | null>(null);
  const gesture = useRef<{
    before: FreeNode;
    start: Rect;
    container: Container;
    /** Where the block was on the screen when the gesture began. */
    screen: DOMRect;
    /** The other selected blocks, which a drag moves along. */
    others: { before: FreeNode; start: Rect }[];
  } | null>(null);

  // A phone that draws the page as a flow puts a block where the flow does, not where its data say:
  // what a gesture starts from is then what is drawn, read from the element.
  const flowing = frame === "phone" && drawsPhoneFlow(data.root) && workspace !== null;
  const drawnRect = (node: FreeNode): Rect | null => {
    const element = flowing && workspace ? elementOf(workspace, node.id) : null;
    return element ? drawnBox(element) : null;
  };
  const rectOf = (node: FreeNode, container: Container): Rect =>
    drawnRect(node) ?? resolveRect(boxFor(node, frame), container);
  /** The block as a gesture sees it before it begins: placed where it is drawn, when the page is a flow. */
  const placedBefore = (node: FreeNode): FreeNode => {
    const rect = drawnRect(node);
    return rect ? (freezeRoot(node, new Map([[node.id, rect]])) as FreeNode) : node;
  };

  /** A drag or a resize begins: remember the rect it starts from and the box it is measured in. */
  const startGesture = () => {
    if (groupInfo && workspace) {
      groupGesture.current = {
        members: groupInfo.placed.map((item) => {
          const el = elementOf(workspace, item.node.id);
          return { ...item, el, transform: el?.style.transform ?? "" };
        }),
        container: groupInfo.container,
        pivot: groupInfo.pivot,
        changed: false,
      };
    }
    setDragging(true);
    const over = () => {
      setDragging(false);
      // A press on the selected block that never became a drag leaves no end event to clear the
      // gesture, and the keys of the editor would wait for it for ever. Moveable's own end event
      // comes first, so only what it left behind is cleared.
      setTimeout(() => {
        gesture.current = null;
        groupGesture.current = null;
      }, 0);
      stopUp();
      stopCancel();
    };
    const stopUp = onWindows(workspace, "pointerup", over);
    const stopCancel = onWindows(workspace, "pointercancel", over);
    // A group has its own gesture, above; nothing of a single block's is made for it.
    if (groupGesture.current) return;
    const node = selectedId ? findNode(data.root, selectedId) : undefined;
    const parent = block?.parentElement;
    if (!node || !isFreeNode(node) || !parent) return;
    // The padding box of the node's real parent, which is what the position maths measure from.
    const container = { w: parent.clientWidth, h: parent.clientHeight };
    gesture.current = {
      before: placedBefore(node),
      start: rectOf(node, container),
      container,
      screen: block?.getBoundingClientRect() ?? new DOMRect(),
      others: picked.flatMap((id) => {
        const other = findNode(data.root, id);
        return other && isFreeNode(other)
          ? [{ before: placedBefore(other), start: rectOf(other, container) }]
          : [];
      }),
    };
  };

  /** Store the box a gesture ended in, once. `next` says which rect that is. */
  const endGesture = (next: (g: NonNullable<typeof gesture.current>) => Rect) => {
    const g = gesture.current;
    if (!g) return;
    gesture.current = null;
    documents.placeBoxes({ items: [{ before: g.before, rect: next(g) }], container: g.container });
  };

  /**
   * The block a dragged block was dropped on, with the sizes to measure in, or `undefined` when it
   * stays in its parent: on the phone, over its own parent or over nothing, over a block that may not
   * hold it. A parent may be turned: both are measured as frames.
   */
  // What a page px is in the rects of the blocks: `zoom` on the screen, 1 inside the frame of the page.
  const unit = block ? pageUnit(block, zoom) : zoom;
  const dropTarget = (
    g: NonNullable<typeof gesture.current>,
    dist: { x: number; y: number },
    toPage = false,
  ) => {
    const from = block?.parentElement;
    if (onPhone || !block || !from || g.others.length > 0) return undefined;
    // `dist` is in the page's own px. The rects of the blocks are in the coordinates of the document they are in:
    // on the screen, `zoom` times the page's px, in the frame of the page, which the zoom does not scale, the same.
    const x = g.screen.left + g.screen.width / 2 + dist.x * unit;
    const y = g.screen.top + g.screen.height / 2 + dist.y * unit;
    // Without nesting, a block only goes out: to a block it is already inside, or the page. The nearest one
    // under its middle takes it, so it does not jump past a box that still holds it.
    const around = nestOnDrop
      ? undefined
      : new Set([data.root.id, ...ancestorIds(data.root, g.before.id)]);
    // Topmost first, so the deepest block under the pointer is met before the ones around it.
    // `toPage` skips the boxes: only the page takes it, to get a block out of the box it is in.
    const found = firstAccepting(
      block.ownerDocument.elementsFromPoint(x, y),
      (id) =>
        (toPage ? id === data.root.id : (around?.has(id) ?? true)) &&
        canMove(registry, data.root, g.before.id, id),
    );
    const hit = found?.element;
    const id = found?.id;
    if (!hit || id === undefined || id === parentOf(data.root, g.before.id)?.id) return undefined;
    const frameOf = (el: HTMLElement) =>
      frameOfElement(el, unit, turnOf(data.root, el.dataset.miditorId ?? "", frame));
    return { id, options: { from: frameOf(from), to: frameOf(hit) } };
  };

  /**
   * The distances from the dragged block to the blocks next to it and to the edges of its parent, in
   * the parent's own px, with where the parent is on the screen. Nothing for several blocks, for a
   * parent that is turned (its px are not upright on the screen) or when there is no parent.
   */
  const measureAround = (
    g: NonNullable<typeof gesture.current>,
    dist: { x: number; y: number },
  ) => {
    const parentNode = parentOf(data.root, g.before.id);
    const parentElement = block?.parentElement;
    if (!parentNode || !parentElement || g.others.length > 0) return null;
    if (turnOf(data.root, parentNode.id, frame) !== 0) return null;
    const moving = moveRect(g.start, dist, boxFor(g.before, frame).rotation);
    const others = parentNode.children.flatMap((child) =>
      child.id !== g.before.id && isFreeNode(child) ? [rectOf(child, g.container)] : [],
    );
    const box = parentElement.getBoundingClientRect();
    return {
      gaps: gapsAround(moving, others, { x: 0, y: 0, w: g.container.w, h: g.container.h }),
      origin: {
        left: box.left + parentElement.clientLeft * zoom,
        top: box.top + parentElement.clientTop * zoom,
        scale: zoom,
      },
    };
  };

  /**
   * With Alt held and a block selected, the distances to the block the pointer rests on, when both
   * are free blocks of the same parent: the same lines as while dragging, for measuring a layout
   * without moving anything.
   */
  const measureBetween = () => {
    if (!block || !selectedId || !hoverId || hoverId === selectedId) return null;
    const parentNode = parentOf(data.root, selectedId);
    const parentElement = block.parentElement;
    if (!parentNode || !parentElement || parentOf(data.root, hoverId)?.id !== parentNode.id) {
      return null;
    }
    if (picked.length > 0 || turnOf(data.root, parentNode.id, frame) !== 0) return null;
    const own = findNode(data.root, selectedId);
    const other = findNode(data.root, hoverId);
    if (!own || !other || !isFreeNode(own) || !isFreeNode(other)) return null;
    const container = { w: parentElement.clientWidth, h: parentElement.clientHeight };
    const box = parentElement.getBoundingClientRect();
    return {
      gaps: gapsAround(rectOf(own, container), [rectOf(other, container)], {
        x: 0,
        y: 0,
        w: container.w,
        h: container.h,
      }),
      origin: {
        left: box.left + parentElement.clientLeft * zoom,
        top: box.top + parentElement.clientTop * zoom,
        scale: zoom,
      },
    };
  };

  /** Tell the page where a drag would drop, so the block there is outlined. Only a changed target is stored. */
  const dragMove = (dist: { x: number; y: number } | null) => {
    const g = gesture.current;
    setMeasure(g && dist ? measureAround(g, dist) : null);
    drop.setCandidate(g && dist ? (dropTarget(g, dist)?.id ?? null) : null);
  };

  /** The blocks of the frame shown turned with it, around its middle; `null` puts them back. */
  const previewGroupTurn = (turn: number | null) => {
    const gg = groupGesture.current;
    if (!gg) return;
    const turned =
      turn === null
        ? null
        : turnGroup(
            gg.members.map((member) => ({ rect: member.rect, rotation: member.rotation })),
            gg.pivot,
            turn,
          );
    gg.members.forEach((member, i) => {
      if (!member.el) return;
      const t = turned?.[i];
      if (!t || turn === null) {
        member.el.style.removeProperty("translate");
        member.el.style.transform = member.transform;
        return;
      }
      const middle = centreOf(member.rect);
      // `translate` is applied before the block's own `rotate`, so the shift is not turned with it.
      member.el.style.translate = `${t.centre.x - middle.x}px ${t.centre.y - middle.y}px`;
      member.el.style.transform = `rotate(${turn}deg)`;
    });
  };

  /**
   * The blocks of the frame, each one's box worked out from where its middle and turn are now, and
   * stored in one step. The previews the frame put on the blocks are taken off first.
   */
  const endGroup = (
    place: (member: NonNullable<typeof groupGesture.current>["members"][number]) => {
      rect: Rect;
      rotation: number;
    },
  ) => {
    const gg = groupGesture.current;
    if (!gg) return;
    groupGesture.current = null;
    gg.changed = true;
    documents.placeBoxes({
      items: gg.members.map((member) => {
        const next = place(member);
        return { before: member.node, rect: next.rect, rotation: next.rotation };
      }),
      container: gg.container,
    });
  };

  const endDrag = (
    dist: { x: number; y: number },
    input?: { altKey: boolean },
    screenBounds?: DOMRect,
  ) => {
    const page = workspace && elementOf(workspace, data.root.id)?.getBoundingClientRect();
    const outsidePage =
      !onPhone &&
      screenBounds &&
      page &&
      (screenBounds.right <= page.left ||
        screenBounds.left >= page.right ||
        screenBounds.bottom <= page.top ||
        screenBounds.top >= page.bottom);
    if (outsidePage) {
      // The full dragged selection has left the page; delete it as one undoable editor action.
      groupGesture.current = null;
      gesture.current = null;
      groupMoved.current = true;
      documents.deleteSelected();
      return;
    }
    if (groupGesture.current) {
      // The frame is not scaled by the zoom, the page is: a distance on the screen is `zoom` times less in the page.
      const dx = dist.x / zoom;
      const dy = dist.y / zoom;
      groupMoved.current = true;
      endGroup((member) => ({
        rect: { ...member.rect, x: member.rect.x + dx, y: member.rect.y + dy },
        rotation: member.rotation,
      }));
      return;
    }
    const g = gesture.current;
    if (g && g.others.length > 0) {
      // Several blocks: all move by the same distance on the screen, and stay in their parent.
      gesture.current = null;
      const turn = boxFor(g.before, frame).rotation;
      const all = [{ before: g.before, start: g.start }, ...g.others];
      documents.placeBoxes({
        items: all.map(({ before, start }) => ({ before, rect: moveRect(start, dist, turn) })),
        container: g.container,
      });
      return;
    }
    // Where the drop lands is what is lit: the page, or a block that the pointer rested on. Alt means the page.
    const picked = g ? dropTarget(g, dist, input?.altKey === true) : undefined;
    const target =
      picked && (picked.id === data.root.id || picked.id === drop.committedRef.current)
        ? picked
        : undefined;
    if (!g || !target) {
      endGesture((done) => moveRect(done.start, dist, boxFor(done.before, frame).rotation));
      return;
    }
    gesture.current = null;
    documents.moveToParent({
      before: g.before,
      rect: moveRect(g.start, dist, boxFor(g.before, frame).rotation),
      container: g.container,
      targetId: target.id,
      options: target.options,
    });
  };

  // Position maths ignore the rotation, so a turn only changes the angle: no `inferBox`.
  const endRotate = (dist: number) => {
    const gg = groupGesture.current;
    if (gg) {
      groupMoved.current = true;
      const turned = turnGroup(
        gg.members.map((member) => ({ rect: member.rect, rotation: member.rotation })),
        gg.pivot,
        dist,
      );
      endGroup((member) => {
        const at = gg.members.indexOf(member);
        const t = turned[at];
        return t
          ? { rect: rectAt(member.rect, t.centre), rotation: t.rotation }
          : { rect: member.rect, rotation: member.rotation };
      });
      return;
    }
    const g = gesture.current;
    if (!g) return;
    gesture.current = null;
    documents.turnBlock({ id: g.before.id, rotation: boxFor(g.before, frame).rotation + dist });
  };

  const endResize = ({ w, h, handle }: ResizeResult) =>
    endGesture((g) => resizeRotated(g.start, boxFor(g.before, frame).rotation, handle, w, h));

  return {
    dragging,
    measure,
    dropId: drop.committed,
    gesture,
    groupMoved,
    pendingDrag,
    dragControls,
    startGesture,
    dragMove,
    previewGroupTurn,
    endDrag,
    endRotate,
    endResize,
    measureBetween,
  };
}
