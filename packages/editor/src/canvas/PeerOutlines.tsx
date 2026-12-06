import { useEffect, useLayoutEffect, useState } from "react";
import { clientRect } from "./client-rect";
import { elementOf } from "./element-of";
import styles from "./PeerOutlines.module.css";

/**
 * Someone else who has the page open, as the host knows them. Experimental.
 */
export interface Peer {
  /** Tells one person, or one of their windows, from another. */
  id: string;
  /** Shown on the first of their blocks. */
  name: string;
  /** Any CSS colour; the name is written on it in white. */
  color: string;
  /** The ids of the blocks they have selected. Ids the page does not have draw nothing. */
  selected: readonly string[];
}

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Mark {
  key: string;
  color: string;
  /** The block as it lies: its own size, turned as it is. */
  box: Rect & { turn: number };
  /** The tag, on the first block of a person: where the upright frame of that block ends. */
  tag: { name: string; right: number; top: number } | null;
}

export interface PeerOutlinesProps {
  peers: readonly Peer[];
  /** Where the blocks are: the canvas, or the body of the frame the page is drawn in. */
  scope: HTMLElement;
  /** The scrolling canvas; nothing is drawn outside of it. */
  workspace: HTMLElement;
  /** The page itself is not outlined. */
  rootId: string;
  /** How far a block is turned, parents included, in degrees. */
  turnOf: (id: string) => number;
  zoom: number;
}

/** The room the tag needs above a block, in px. */
const ABOVE = 18;

function measure({ peers, scope, workspace, rootId, turnOf, zoom }: PeerOutlinesProps) {
  const view = workspace.getBoundingClientRect();
  const layer = {
    left: view.left + workspace.clientLeft,
    top: view.top + workspace.clientTop,
    width: workspace.clientWidth,
    height: workspace.clientHeight,
  };
  const marks: Mark[] = [];
  for (const peer of peers) {
    let tagged = false;
    for (const id of peer.selected) {
      const element = id === rootId ? null : elementOf(scope, id);
      // A block this screen hides has no size, and gets no frame.
      if (!element || element.offsetWidth === 0) continue;
      const upright = clientRect(element);
      const width = element.offsetWidth * zoom;
      const height = element.offsetHeight * zoom;
      const above = upright.top - layer.top - ABOVE;
      marks.push({
        key: `${peer.id}:${id}`,
        color: peer.color,
        box: {
          left: upright.left + upright.width / 2 - width / 2 - layer.left,
          top: upright.top + upright.height / 2 - height / 2 - layer.top,
          width,
          height,
          turn: turnOf(id),
        },
        tag: tagged
          ? null
          : {
              name: peer.name,
              right: layer.left + layer.width - (upright.left + upright.width),
              top: above < 0 ? upright.top - layer.top : above,
            },
      });
      tagged = true;
    }
  }
  return { layer, marks };
}

/**
 * The blocks other people have selected, each framed in the colour of the person. Drawn over the
 * canvas and never in the way of a press. They are measured after each render and when the canvas
 * scrolls or the window changes.
 */
export function PeerOutlines(props: PeerOutlinesProps) {
  const [drawn, setDrawn] = useState<ReturnType<typeof measure> | null>(null);
  const { workspace } = props;

  const locate = () => {
    const next = measure(props);
    setDrawn((now) => (now && JSON.stringify(now) === JSON.stringify(next) ? now : next));
  };

  // After every render, since a block may have moved, changed size, come or gone.
  useLayoutEffect(locate);

  useEffect(() => {
    workspace.addEventListener("scroll", locate, { passive: true });
    window.addEventListener("resize", locate);
    return () => {
      workspace.removeEventListener("scroll", locate);
      window.removeEventListener("resize", locate);
    };
  });

  if (!drawn || drawn.marks.length === 0) return null;
  return (
    <div aria-hidden="true" className={styles.layer} style={drawn.layer}>
      {drawn.marks.map(({ key, color, box: { turn, ...box }, tag }) => (
        <div key={key}>
          <div
            data-miditor-peer=""
            className={styles.outline}
            style={{ ...box, outlineColor: color, transform: `rotate(${turn}deg)` }}
          />
          {tag && (
            <div
              className={styles.tag}
              style={{ right: tag.right, top: tag.top, background: color }}
            >
              {tag.name}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
