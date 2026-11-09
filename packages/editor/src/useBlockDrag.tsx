import type { NewNodeOverrides } from "@miditor/core";
import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import styles from "./BlocksPanel.module.css";
import { Icon, type IconName } from "./icons";

export interface BlockDragCallbacks {
  /** A card is being dragged: where the pointer is now, or `null` when the drag is over. */
  onDragMove?: ((type: string, point: { x: number; y: number } | null) => void) | undefined;
  /** A card was dropped here, in screen px, with the values it carried. Not called when the drag is cancelled with Esc. */
  onDrop?:
    | ((
        type: string,
        point: { x: number; y: number },
        input?: { alt: boolean },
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
}

/**
 * The press-or-drag of a library card, shared by the Blocks panel and the panels of the host's tools:
 * a press that stays put is a click; past `DRAG_FROM` px it is a drag that ends where the pointer is let go.
 * `allowed` says whether a kind may be put on the page right now (the phone and permissions say no).
 */
export function useBlockDrag(
  { onDragMove, onDrop }: BlockDragCallbacks,
  allowed: (type: string) => boolean,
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
    overrides?: NewNodeOverrides,
  ) => {
    if (!allowed(type) || event.button !== 0) return;
    // A drag that ended off the card sent no click to it, so the flag of that drag is stale.
    dragged.current = false;
    const from = { x: event.clientX, y: event.clientY };
    let moved = false;
    const move = (e: globalThis.PointerEvent) => {
      if (!moved && Math.hypot(e.clientX - from.x, e.clientY - from.y) < DRAG_FROM) return;
      moved = true;
      const point = { x: e.clientX, y: e.clientY };
      setGhost({ type, ...info, ...point });
      latest.current.onDragMove?.(type, point);
    };
    const end = (cancelled: boolean, e?: globalThis.PointerEvent) => {
      stop.current?.();
      stop.current = null;
      setGhost(null);
      if (!moved) return;
      dragged.current = true;
      // The drop reads what is lit before the drag is told that it is over.
      if (!cancelled && e) {
        latest.current.onDrop?.(type, { x: e.clientX, y: e.clientY }, { alt: e.altKey }, overrides);
      }
      latest.current.onDragMove?.(type, null);
    };
    const up = (e: globalThis.PointerEvent) => end(false, e);
    const cancel = () => end(true);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") cancel();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key);
    stop.current = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key);
    };
  };

  /** True once, right after a drag ended on a card: that card's click is the end of the drag, not a choice. */
  const wasDragged = () => {
    const was = dragged.current;
    dragged.current = false;
    return was;
  };

  const ghostNode: ReactNode = ghost && (
    <div aria-hidden="true" className={styles.ghost} style={{ left: ghost.x, top: ghost.y }}>
      <Icon name={ghost.icon} size={16} />
      {ghost.label}
    </div>
  );

  return { press, wasDragged, ghost: ghostNode };
}
