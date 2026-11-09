/**
 * The shapes the `Shape` block offers, in the order a picker offers them: the plain ones first, the
 * frames that dress a whole card after. The same list is the choice of the `shape` field, so a value
 * saved in a page is always one of these names (or an older one, which draws as a rectangle).
 */
export const SHAPE_NAMES = [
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
] as const;

export type ShapeName = (typeof SHAPE_NAMES)[number];

/**
 * How a box is cut into a shape. Every key is written, so a style set once keeps its keys when the
 * shape changes. A mask is an image a browser reads through; a clip path cuts with a polygon.
 */
export interface ShapeGeometry {
  borderRadius: string;
  clipPath: string;
  maskImage: string;
  maskSize: string;
  maskRepeat: string;
  maskPosition: string;
}

const RECTANGLE: ShapeGeometry = {
  borderRadius: "0",
  clipPath: "none",
  maskImage: "none",
  maskSize: "100% 100%",
  maskRepeat: "no-repeat",
  maskPosition: "center",
};

/** A white outline drawn in a 100 by 100 box, which the block stretches to its own size. */
const maskOf = (body: string): string =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none">${body}</svg>`)}")`;

const point = (radius: number, angle: number) =>
  `${(50 + radius * Math.cos(angle)).toFixed(2)} ${(50 + radius * Math.sin(angle)).toFixed(2)}`;

/**
 * A scalloped rim: half-circle bumps around the edge. The circle the bump centres sit on is chosen so
 * the tops of the bumps touch the box, whatever the number of bumps.
 */
const scallopPath = (bumps = 16): string => {
  const radius = 50 / (Math.cos(Math.PI / bumps) + Math.sin(Math.PI / bumps));
  const bump = radius * Math.sin(Math.PI / bumps);
  const step = (Math.PI * 2) / bumps;
  let path = `M ${point(radius, 0)}`;
  for (let i = 1; i <= bumps; i++) {
    path += ` A ${bump.toFixed(2)} ${bump.toFixed(2)} 0 0 1 ${point(radius, i * step)}`;
  }
  return `${path} Z`;
};

/** A seal rim: straight teeth, the outer ones touching the box. */
const sealPath = (teeth = 32): string => {
  const step = (Math.PI * 2) / teeth;
  let path = "";
  for (let i = 0; i < teeth; i++) {
    const radius = i % 2 === 0 ? 50 : 39;
    path += `${i === 0 ? "M" : " L"} ${point(radius, i * step)}`;
  }
  return `${path} Z`;
};

// A crescent is a circle with another circle taken out of it: the two outlines together, with the
// even-odd rule, leave only the moon.
const crescentPath =
  "M96 50A46 46 0 1 0 4 50A46 46 0 1 0 96 50ZM104 50A40 40 0 1 0 24 50A40 40 0 1 0 104 50Z";

const GEOMETRY: Record<ShapeName, ShapeGeometry> = {
  rectangle: RECTANGLE,
  ellipse: { ...RECTANGLE, borderRadius: "50%" },
  triangle: { ...RECTANGLE, clipPath: "polygon(50% 0, 100% 100%, 0 100%)" },
  rounded: { ...RECTANGLE, borderRadius: "18%" },
  pill: { ...RECTANGLE, borderRadius: "9999px" },
  diamond: { ...RECTANGLE, clipPath: "polygon(50% 0, 100% 50%, 50% 100%, 0 50%)" },
  pentagon: {
    ...RECTANGLE,
    clipPath: "polygon(50% 0, 100% 38%, 81.5% 100%, 18.5% 100%, 0 38%)",
  },
  hexagon: {
    ...RECTANGLE,
    clipPath: "polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%)",
  },
  // An arch is a rounded top standing on a flat floor; a semicircle is the bottom half of an ellipse.
  arch: { ...RECTANGLE, borderRadius: "50% 50% 0 0 / 100% 100% 0 0" },
  semicircle: { ...RECTANGLE, borderRadius: "0 0 50% 50% / 0 0 100% 100%" },
  scallop: { ...RECTANGLE, maskImage: maskOf(`<path fill="#fff" d="${scallopPath()}"/>`) },
  seal: { ...RECTANGLE, maskImage: maskOf(`<path fill="#fff" d="${sealPath()}"/>`) },
  crescent: {
    ...RECTANGLE,
    maskImage: maskOf(`<path fill="#fff" fill-rule="evenodd" d="${crescentPath}"/>`),
  },
};

/**
 * How a stored shape value cuts a box. Anything missing, not a string or not a shape this version
 * knows is a rectangle, so saved data from any version draws something.
 */
export function shapeGeometry(value: unknown): ShapeGeometry {
  const name = SHAPE_NAMES.find((shape) => shape === value);
  return { ...(name ? GEOMETRY[name] : RECTANGLE) };
}
