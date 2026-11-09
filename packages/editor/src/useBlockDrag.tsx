import type { NewNodeOverrides } from "@miditor/core";
import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styles from "./BlocksPanel.module.css";
import { Icon, type IconName } from "./icons";
import { clientPoint, onWindows } from "./canvas/client-rect";
import type { DragAnchor, DragPreviewBounds, DragPreviewOptions } from "./block-drag";

export interface BlockDragCallbacks {
  /** A card is being dragged. Returns the exact screen rectangle it would occupy on the page. */
  onDragMove?: ((type: string, point: { x: number; y: number } | null, anchor?: DragAnchor, overrides?: NewNodeOverrides, alt?: boolean) => DragPreviewBounds | void) | undefined;
  /** A card was dropped here, in screen px, with the values it carried. Not called when the drag is cancelled with Esc. */
  onDrop?:
    | ((
        type: string,
        point: { x: number; y: number },
        input?: { alt: boolean; anchor?: DragAnchor },
        overrides?: NewNodeOverrides,
      ) => void)
    | undefined;
}

/** How far the pointer goes, in px, before a press on a card is a drag and not a click. */
const DRAG_FROM = 4;

interface Ghost {
  type: string;
  label: string;
  icon: IconName;
  x: number;
  y: number;
  anchor: DragAnchor;
  preview?: ReactNode | undefined;
  width?: number | undefined;
  height?: number | undefined;
  bounds?: DragPreviewBounds | undefined;
}

/**
 * The press-or-drag of a library card, shared by the Blocks panel and the panels of the host's tools:
 * a press that stays put is a click; past `DRAG_FROM` px it is a drag that ends where the pointer is let go.
 * `allowed` says whether a kind may be put on the page right now (the phone and permissions say no).
 */
export function useBlockDrag(
  { onDragMove, onDrop }: BlockDragCallbacks,
  allowed: (type: string) => boolean,
  scope?: Element | null,
) {
  const [ghost, setGhost] = useState<Ghost | null>(null);
  // A drag ends with a click event on the card; that click must not add a second block.
  const dragged = useRef(false);
  // The newest callbacks, for the listeners of a drag that began some renders ago.
  const latest = useRef({ onDragMove, onDrop });
  latest.current = { onDragMove, onDrop };
  const stop = useRef<(() => void) | null>(null);
  // A drag is dropped when the panel goes away.
  useEffect(() => () => stop.current?.(), []);

  const press = (
    event: PointerEvent<HTMLElement>,
    type: string,
    info: { label: string; icon: IconName },
    options?: DragPreviewOptions,
  ) => {
    if (!allowed(type) || event.button !== 0) return;
    // A drag that ended off the card sent no click to it, so the flag of that drag is stale.
    dragged.current = false;
    const source = options?.source ?? event.currentTarget;
    const rect = source.getBoundingClientRect();
    const start = clientPoint(event);
    const anchor = {
      x: rect.width > 0 ? Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)) : 0.5,
      y: rect.height > 0 ? Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)) : 0.5,
    };
    const from = start;
    let moved = false;
    const move = (e: globalThis.PointerEvent) => {
      const point = clientPoint(e);
      if (!moved && Math.hypot(point.x - from.x, point.y - from.y) < DRAG_FROM) return;
      moved = true;
      const bounds = latest.current.onDragMove?.(type, point, anchor, options?.overrides, e.altKey);
      setGhost({
        type,
        ...info,
        x: point.x,
        y: point.y,
        anchor,
        preview: options?.preview,
        width: rect.width,
        height: rect.height,
        bounds: bounds || undefined,
      });
    };
    const end = (cancelled: boolean, e?: globalThis.PointerEvent) => {
      stop.current?.();
      stop.current = null;
      setGhost(null);
      if (!moved) return;
      dragged.current = true;
      // The drop reads what is lit before the drag is told that it is over.
      if (!cancelled && e) {
        latest.current.onDrop?.(type, clientPoint(e), { alt: e.altKey, anchor }, options?.overrides);
      }
      latest.current.onDragMove?.(type, null);
    };
    const up = (e: globalThis.PointerEvent) => end(false, e);
    const cancel = () => end(true);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") cancel();
    };
    const dropDocument = scope?.querySelector<HTMLIFrameElement>("iframe[title='Page']")?.contentDocument;
    const stopMove = onWindows(dropDocument?.body ?? scope ?? null, "pointermove", move);
    const stopPointerUp = onWindows(dropDocument?.body ?? scope ?? null, "pointerup", up);
    const stopPointerCancel = onWindows(dropDocument?.body ?? scope ?? null, "pointercancel", cancel);
    const stopKey = onWindows(dropDocument?.body ?? scope ?? null, "keydown", key);
    stop.current = () => {
      stopMove();
      stopPointerUp();
      stopPointerCancel();
      stopKey();
    };
  };

  /** True once, right after a drag ended on a card: that card's click is the end of the drag, not a choice. */
  const wasDragged = () => {
    const was = dragged.current;
    dragged.current = false;
    return was;
  };

  const ghostContent = ghost && (ghost.preview ? (
    <div aria-hidden="true" className={styles.ghostPreview} style={{ left: ghost.bounds?.left ?? ghost.x - (ghost.width ?? 0) * ghost.anchor.x, top: ghost.bounds?.top ?? ghost.y - (ghost.height ?? 0) * ghost.anchor.y, width: ghost.bounds?.width ?? ghost.width, height: ghost.bounds?.height ?? ghost.height }}>
      {ghost.preview}
    </div>
  ) : (
    <div aria-hidden="true" className={styles.ghost} style={{ left: ghost.x, top: ghost.y }}>
      <Icon name={ghost.icon} size={16} />
      {ghost.label}
    </div>
  ));
  const ghostNode: ReactNode = ghostContent && (typeof document === "undefined" ? ghostContent : createPortal(ghostContent, document.body));

  return { press, wasDragged, ghost: ghostNode };
}
