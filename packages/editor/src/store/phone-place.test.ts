import {
  boxFor,
  builtInRegistry,
  emptyPage,
  type FreeNode,
  findNode,
  insertNode,
  newNode,
  pageHeightOn,
  resolveRect,
  type TreeNode,
  updateNode,
  withFreeBox,
  withPhoneBox,
} from "@miditor/core";
import { describe, expect, it } from "vitest";
import { type Env, edit, initialDocumentState } from "./document";
import { initialSelectionState } from "./selection";
import { dropBlock } from "./structure";
import { initialViewState } from "./view";

const env: Env = { limit: 100, registry: builtInRegistry };

const box = (x: number, y: number, w: number, h: number) =>
  ({
    x: { anchor: "start", offset: x },
    y: { anchor: "start", offset: y },
    w: { kind: "px", v: w },
    h: { kind: "px", v: h },
    rotation: 0,
  }) as const;

/** A desktop page of two sections stacked, each placed by hand on the phone, the pages of set heights. */
function sectioned() {
  const section = (id: string, deskY: number, phoneY: number) => {
    const node = newNode(builtInRegistry, "Container", id, { w: 960, h: 2000 }) as FreeNode;
    return withPhoneBox(withFreeBox(node, box(0, deskY, 960, 1000)), box(0, phoneY, 375, 600));
  };
  const empty = emptyPage().root;
  let root: TreeNode = { ...empty, styles: { minHeight: 2000, phoneMinHeight: 1200 } };
  root = insertNode(root, "root", section("top", 0, 0));
  root = insertNode(root, "root", section("end", 1000, 600));
  return {
    ...initialViewState({ narrow: false }),
    ...initialSelectionState("root"),
    ...initialDocumentState({ ...emptyPage(), root }),
  };
}

type State = ReturnType<typeof sectioned>;

const phoneRect = (state: State, id: string) => {
  const root = state.history.present.root;
  const node = findNode(root, id) as FreeNode;
  return resolveRect(boxFor(node, "phone"), { w: 375, h: pageHeightOn(root, "phone") as number });
};

/** An image let go with its centre at (480, 500), the middle of the top section. */
const dropped = () => {
  const next = dropBlock(
    sectioned(),
    { kind: "Image", parentId: "root", container: { w: 960, h: 2000 }, at: { x: 480, y: 500 } },
    env,
  );
  return { state: next, id: next.selectedId as string };
};

const change = (state: State, id: string, make: (node: FreeNode) => FreeNode) =>
  edit(
    state,
    (page) => ({ ...page, root: updateNode(page.root, id, (n) => make(n as FreeNode)) }),
    env,
  );

const move = (state: State, id: string, x: number, y: number) =>
  change(state, id, (node) => {
    const { w, h } = boxFor(node, "desktop");
    return withFreeBox(node, { ...box(x, y, 0, 0), w, h });
  });

describe("a block added to a page placed by hand for the phone", () => {
  it("lands in the same section, inside the page, with its shape kept", () => {
    const { state, id } = dropped();
    const image = findNode(state.history.present.root, id) as FreeNode;
    const desk = resolveRect(boxFor(image, "desktop"), { w: 960, h: 2000 });
    const rect = phoneRect(state, id);
    expect(rect.x + rect.w / 2).toBeCloseTo(((desk.x + desk.w / 2) / 960) * 375, -0.5);
    // Halfway down the top section on the desktop, so halfway down it on the phone too.
    expect(rect.y + rect.h / 2).toBeCloseTo(((desk.y + desk.h / 2) / 1000) * 600, -0.5);
    expect(rect.w / rect.h).toBeCloseTo(desk.w / desk.h, 1);
    expect(rect.x).toBeGreaterThanOrEqual(16);
    expect(rect.x + rect.w).toBeLessThanOrEqual(359);
  });

  it("follows a move on the desktop to another section", () => {
    const { state, id } = dropped();
    const rect = phoneRect(move(state, id, 360, 1700), id);
    expect(rect.y).toBeGreaterThan(600);
    expect(rect.y + rect.h).toBeLessThanOrEqual(1200);
  });

  it("stays where a person put it on the phone", () => {
    const { state, id } = dropped();
    const byHand = change(state, id, (node) => withPhoneBox(node, box(10, 20, 100, 80)));
    const moved = move(byHand, id, 360, 1700);
    expect(phoneRect(moved, id)).toEqual({ x: 10, y: 20, w: 100, h: 80 });
  });

  it("keeps following after the block it lies on is moved", () => {
    const first = dropped();
    // Made big enough to hold a second image, which it then places on the phone.
    const under = change(first.state, first.id, (node) =>
      withFreeBox(node, box(230, 350, 500, 300)),
    );
    const top = dropBlock(
      under,
      { kind: "Image", parentId: "root", container: { w: 960, h: 2000 }, at: { x: 590, y: 500 } },
      env,
    );
    const id = top.selectedId as string;
    const apart = move(top, first.id, 100, 100);
    expect(phoneRect(move(apart, id, 360, 1700), id).y).toBeGreaterThan(600);
  });
});
