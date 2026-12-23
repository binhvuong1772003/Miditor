import {
  boxFor,
  DEVICE_WIDTH,
  type Device,
  type FreeBox,
  type FreeNode,
  isFreeNode,
  isPhoneAuto,
  type PageData,
  PHONE_PAGE_MIN_HEIGHT,
  pageHeightOn,
  type Rect,
  resolveRect,
  type TreeNode,
  withPhoneBox,
} from "@miditor/core";

/** The room, in px, kept at each side of a phone page. */
const MARGIN = 16;

const between = (value: number, low: number, high: number) => Math.max(low, Math.min(value, high));

/**
 * Where a free block of the page goes on a phone that has places set by hand: at the same spot of the
 * same section as on the desktop. The section is the smallest earlier block it lies on; with none, the
 * spot is the same share of the page. Only earlier blocks are read, so the answer for a block does not
 * change when others are added after it.
 */
function phonePlace(root: TreeNode, node: FreeNode): FreeBox {
  const index = root.children.findIndex((child) => child.id === node.id);
  const earlier = index < 0 ? root.children : root.children.slice(0, index);
  const before = { ...root, children: earlier };
  const page = (device: Device) => ({
    w: DEVICE_WIDTH[device],
    h: pageHeightOn(before, device) ?? PHONE_PAGE_MIN_HEIGHT,
  });
  const desktop = page("desktop");
  const phone = page("phone");
  const own = resolveRect(boxFor(node, "desktop"), desktop);
  const centre = { x: own.x + own.w / 2, y: own.y + own.h / 2 };

  let host: { on: Rect; to: Rect } | undefined;
  for (const child of earlier) {
    if (!isFreeNode(child)) continue;
    const on = resolveRect(boxFor(child, "desktop"), desktop);
    const holds =
      on.w >= own.w &&
      on.h >= own.h &&
      centre.x >= on.x &&
      centre.x <= on.x + on.w &&
      centre.y >= on.y &&
      centre.y <= on.y + on.h;
    if (holds && (!host || on.w * on.h <= host.on.w * host.on.h)) {
      host = { on, to: resolveRect(boxFor(child, "phone"), phone) };
    }
  }
  const from = host?.on ?? { x: 0, y: 0, ...desktop };
  const to = host?.to ?? { x: 0, y: 0, ...phone };

  const w = Math.min(own.w, phone.w - 2 * MARGIN);
  const h = own.w > 0 ? (own.h * w) / own.w : own.h;
  const x = to.x + ((centre.x - from.x) / from.w) * to.w - w / 2;
  const y = to.y + ((centre.y - from.y) / from.h) * to.h - h / 2;
  return {
    x: { anchor: "start", offset: Math.round(between(x, MARGIN, phone.w - MARGIN - w)) },
    y: { anchor: "start", offset: Math.round(between(y, 0, phone.h - h)) },
    w: { kind: "px", v: Math.round(w) },
    h: { kind: "px", v: Math.round(h) },
    rotation: node.rotation,
  };
}

/**
 * A block added to a page that has places of its own for the phone gets one too, near where it is on
 * the desktop. A page that is a flow needs nothing: the flow puts the new block where it belongs.
 */
export function withPhonePlace(root: TreeNode, parentId: string, node: TreeNode): TreeNode {
  if (parentId !== root.id || !isFreeNode(node) || isPhoneAuto(root)) return node;
  return withPhoneBox(node, phonePlace(root, node));
}

const axis = (a: FreeBox["x"]) => Object.values(a).join();
const sameBox = (a: FreeBox, b: FreeBox) =>
  axis(a.x) === axis(b.x) &&
  axis(a.y) === axis(b.y) &&
  a.w.kind === b.w.kind &&
  a.w.v === b.w.v &&
  a.h.kind === b.h.kind &&
  a.h.v === b.h.v &&
  a.rotation === b.rotation;

const moved = (now: TreeNode, was: TreeNode) =>
  now !== was &&
  isFreeNode(now) &&
  isFreeNode(was) &&
  !sameBox(boxFor(now, "desktop"), boxFor(was, "desktop"));

/**
 * A block that is still where `withPhonePlace` put it follows when blocks are moved or sized on the
 * desktop. One a person has placed on the phone is somewhere else, and stays there.
 */
export function followOnPhone(prev: PageData, next: PageData): PageData {
  if (prev === next) return next;
  const old = new Map(prev.root.children.map((child) => [child.id, child]));
  if (
    !next.root.children.some((node) => {
      const was = old.get(node.id);
      return was !== undefined && "position" in node && moved(node, was);
    })
  ) {
    return next;
  }
  // Every follower is placed again, not only the moved ones: the block it lies on may be what moved.
  // In order, so that a follower is placed on blocks that are already in their new places.
  let root = next.root;
  next.root.children.forEach((node, index) => {
    const was = old.get(node.id);
    // Only a block with a place of its own on the phone, before and after, can be one that follows.
    if (!was || !("phone" in was) || !("phone" in node)) return;
    if (!isFreeNode(node) || !isFreeNode(was) || !node.phone || !was.phone) return;
    if (!sameBox(node.phone, was.phone) || !sameBox(was.phone, phonePlace(prev.root, was))) return;
    const phone = phonePlace(root, node);
    if (sameBox(phone, node.phone)) return;
    const children = [...root.children];
    children[index] = withPhoneBox(node, phone);
    root = { ...root, children };
  });
  return root === next.root ? next : { ...next, root };
}
