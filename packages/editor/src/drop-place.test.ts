import { type FreeNode, newBlock, resolveRect, type TreeNode } from "@miditor/core";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { fitsInside, localPoint, placeAt, shiftTo } from "./drop-place";

const container = { w: 800, h: 600 };
const block = newBlock("a", container, { w: 160, h: 44 });

describe("placeAt", () => {
  it("keeps a block that fits inside the container, whatever the point", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -500, max: 1500 }),
        fc.integer({ min: -500, max: 1500 }),
        (x, y) => {
          const placed = placeAt(block, container, { x, y });
          const rect = resolveRect(
            {
              x: placed.position.x,
              y: placed.position.y,
              w: placed.size.w,
              h: placed.size.h,
              rotation: placed.rotation,
            },
            container,
          );
          return (
            rect.x >= 0 &&
            rect.y >= 0 &&
            rect.x + rect.w <= container.w + 1 &&
            rect.y + rect.h <= container.h + 1 &&
            rect.w === 160 &&
            rect.h === 44
          );
        },
      ),
    );
  });

  it("is centred on the point when there is room", () => {
    const placed = placeAt(block, container, { x: 300, y: 200 });
    const rect = resolveRect(
      {
        x: placed.position.x,
        y: placed.position.y,
        w: placed.size.w,
        h: placed.size.h,
        rotation: placed.rotation,
      },
      container,
    );
    expect(rect.x + rect.w / 2).toBeCloseTo(300, 0);
    expect(rect.y + rect.h / 2).toBeCloseTo(200, 0);
  });

  it("keeps the grabbed part of a block under the pointer", () => {
    const placed = placeAt(block, container, { x: 300, y: 200 }, { x: 0.25, y: 0.75 });
    const rect = resolveRect(
      {
        x: placed.position.x,
        y: placed.position.y,
        w: placed.size.w,
        h: placed.size.h,
        rotation: placed.rotation,
      },
      container,
    );
    expect(rect.x).toBe(260);
    expect(rect.y).toBe(167);
  });

  it("clamps an anchored block to the edges of its container", () => {
    const placed = placeAt(block, container, { x: 0, y: 0 }, { x: 0.25, y: 0.75 });
    const rect = resolveRect(
      {
        x: placed.position.x,
        y: placed.position.y,
        w: placed.size.w,
        h: placed.size.h,
        rotation: placed.rotation,
      },
      container,
    );
    expect(rect.x).toBe(0);
    expect(rect.y).toBe(0);
  });

  it("does not change the kind of the block or its id", () => {
    const placed = placeAt(block, container, { x: 10, y: 10 });
    expect(placed.id).toBe("a");
    expect(placed.type).toBe(block.type);
  });
});

describe("localPoint", () => {
  it("is the pointer inside the element at 100%", () => {
    const box = { left: 100, top: 50, clientLeft: 0, clientTop: 0 };
    expect(localPoint({ x: 160, y: 90 }, box, 1)).toEqual({ x: 60, y: 40 });
  });
  it("divides by the zoom and leaves out the border", () => {
    const box = { left: 100, top: 50, clientLeft: 1, clientTop: 1 };
    expect(localPoint({ x: 200, y: 150 }, box, 0.5)).toEqual({ x: 199, y: 199 });
    expect(localPoint({ x: 200, y: 150 }, box, 2)).toEqual({ x: 49, y: 49 });
  });
});

describe("shiftTo", () => {
  const free = (id: string, x: number, y: number): FreeNode => {
    const made = newBlock(id, container, { w: 100, h: 50 });
    return {
      ...made,
      position: {
        ...made.position,
        x: { anchor: "start" as const, offset: x },
        y: { anchor: "start" as const, offset: y },
      },
    };
  };

  it("puts the middle of the blocks, taken together, at the point", () => {
    // They cover 0..300 by 0..150 together, so their middle is (150, 75).
    const nodes = [free("a", 0, 0), free("b", 200, 100)];
    expect(shiftTo(nodes, container, { x: 400, y: 300 })).toEqual({ x: 250, y: 225 });
  });

  it("keeps them inside the container", () => {
    const nodes = [free("a", 20, 30)];
    expect(shiftTo(nodes, container, { x: 0, y: 0 })).toEqual({ x: -20, y: -30 });
    expect(shiftTo(nodes, container, { x: 5000, y: 5000 })).toEqual({ x: 680, y: 520 });
  });

  it("gives nothing when no block is placed freely", () => {
    const flow = { ...free("a", 0, 0), position: { mode: "flow" } } as TreeNode;
    expect(shiftTo([flow], container, { x: 1, y: 1 })).toBeUndefined();
  });

  it("takes blocks into a box only when they are smaller than it, together", () => {
    const one = [free("a", 0, 0)];
    expect(fitsInside(one, { w: 101, h: 51 })).toBe(true);
    // A box as big as the block is a copy of it, or looks like one: not a place to put it.
    expect(fitsInside(one, { w: 100, h: 50 })).toBe(false);
    expect(fitsInside([free("a", 0, 0), free("b", 200, 100)], { w: 250, h: 400 })).toBe(false);
  });
});
