import { describe, expect, it } from "vitest";
import { SHAPE_NAMES, shapeGeometry } from "./shape";

/** A rectangle: the shape anything missing or unknown falls back to. */
const RECTANGLE = {
  borderRadius: "0",
  clipPath: "none",
  maskImage: "none",
  maskSize: "100% 100%",
  maskRepeat: "no-repeat",
  maskPosition: "center",
};

describe("SHAPE_NAMES", () => {
  it("lists the basic shapes and the frames, in the order a picker offers them", () => {
    expect(SHAPE_NAMES).toEqual([
      "rectangle",
      "ellipse",
      "triangle",
      "rounded",
      "pill",
      "diamond",
      "pentagon",
      "hexagon",
      "arch",
      "semicircle",
      "scallop",
      "seal",
      "crescent",
    ]);
  });
});

describe("shapeGeometry", () => {
  it("is a plain rectangle when the stored shape is missing, unknown or not a string", () => {
    expect(shapeGeometry(undefined)).toEqual(RECTANGLE);
    expect(shapeGeometry("star")).toEqual(RECTANGLE);
    expect(shapeGeometry(7)).toEqual(RECTANGLE);
    expect(shapeGeometry("rectangle")).toEqual(RECTANGLE);
  });

  it("rounds the shapes with a radius", () => {
    expect(shapeGeometry("ellipse")).toMatchObject({ borderRadius: "50%", clipPath: "none" });
    expect(shapeGeometry("rounded")).toMatchObject({ borderRadius: "18%", clipPath: "none" });
    expect(shapeGeometry("pill")).toMatchObject({ borderRadius: "9999px", clipPath: "none" });
    expect(shapeGeometry("arch")).toMatchObject({
      borderRadius: "50% 50% 0 0 / 100% 100% 0 0",
      clipPath: "none",
    });
    expect(shapeGeometry("semicircle")).toMatchObject({
      borderRadius: "0 0 50% 50% / 0 0 100% 100%",
      clipPath: "none",
    });
  });

  it("clips the shapes with straight edges", () => {
    expect(shapeGeometry("triangle").clipPath).toBe("polygon(50% 0, 100% 100%, 0 100%)");
    expect(shapeGeometry("diamond").clipPath).toBe("polygon(50% 0, 100% 50%, 50% 100%, 0 50%)");
    expect(shapeGeometry("pentagon").clipPath).not.toBe("none");
    expect(shapeGeometry("hexagon").clipPath).not.toBe("none");
    for (const shape of ["triangle", "diamond", "pentagon", "hexagon"]) {
      expect(shapeGeometry(shape)).toMatchObject({ borderRadius: "0", maskImage: "none" });
    }
  });

  it("masks the shapes whose outline is curved all the way round", () => {
    for (const shape of ["scallop", "seal", "crescent"]) {
      const geometry = shapeGeometry(shape);
      expect(geometry.maskImage.startsWith('url("data:image/svg+xml,')).toBe(true);
      expect(geometry).toMatchObject({
        borderRadius: "0",
        clipPath: "none",
        maskSize: "100% 100%",
        maskRepeat: "no-repeat",
      });
    }
  });

  it("gives each shape a look of its own", () => {
    const looks = SHAPE_NAMES.map((shape) => JSON.stringify(shapeGeometry(shape)));
    expect(new Set(looks).size).toBe(SHAPE_NAMES.length);
  });
});
