import type { JsonValue, NodeStyles } from "../tree/types";

/**
 * A prop a person can edit, and the rules its value must follow. The registry stays plain data, so
 * it can be tested, and the editor can build its fields from it.
 */
export type Field = FieldKind & {
  /**
   * True when a person may give the prop another value for the phone, which is then kept in the
   * `phoneProps` of the block. Only for a prop that makes sense per screen, like the size of a text.
   */
  perDevice?: boolean;
  /**
   * The name of the section of the panel this field is shown under, such as "Typography". Fields with
   * the same name are shown together, in the order of the registry; a field with none is shown first.
   */
  group?: string;
  /** One short sentence about the field, which the panel shows when it is pointed at. */
  help?: string;
  /**
   * True when the panel does not show this field: its value is chosen another way before the block
   * is added, such as the shape of a `Shape` (see `ComponentDef.shapes`). The prop stays declared, so
   * a page may still store it and `validateProps` still checks it.
   */
  hidden?: boolean;
};

type FieldKind =
  | {
      type: "text";
      label: string;
      maxLength?: number;
      /** The words can run over several lines, so the panel gives them a box instead of one line. */
      multiline?: boolean;
    }
  | {
      type: "number";
      label: string;
      min?: number;
      max?: number;
      /** What the number counts, shown after it: "px", "%", "°". */
      unit?: string;
    }
  | { type: "select"; label: string; options: readonly string[] }
  | { type: "boolean"; label: string }
  /** A stored `#rrggbb` or a theme colour such as `@primary`, see `isColorValue`. */
  | { type: "color"; label: string }
  /** A stored picture address, see `isImageUrl`; an empty string means no picture yet. */
  | { type: "image"; label: string }
  /** A stored link address, see `isLinkUrl`; an empty string means no link yet. */
  | { type: "link"; label: string }
  /**
   * A font chosen from the list the host gives the editor: stored as its font stack (see
   * `isFontStack`), or an empty string for the font of the page. `body` and `heading`, the roles
   * older pages used, are still read.
   */
  | { type: "font"; label: string }
  /** The name of an action the host handles, see `isActionName`; an empty string means none. */
  | { type: "action"; label: string }
  /** The values handed to the action, see `isPayload`. */
  | { type: "payload"; label: string }
  /**
   * A value of any JSON shape that the host's own input edits. `kind` names the input the host gave the
   * editor (`config.customFields`); the registry stays plain data, so the input itself is not here.
   */
  | { type: "custom"; label: string; kind: string }
  /**
   * A list of values that all follow `item`: the menu entries of a navigation, the cards of a row. At
   * most `MAX_ITEMS` long (100), and `maxItems` can only lower that.
   */
  | { type: "array"; label: string; item: ItemField; minItems?: number; maxItems?: number }
  /**
   * A choice from a list that the host keeps (products, articles, pages): stored as `null` or
   * `{ id, label }`, and when the host's item has them `data` (what a block shows of it, at most
   * `MAX_EXTERNAL_DATA` bytes) and `at` (the ISO time `data` was taken). `source` names the search the host gave the editor (`config.sources`).
   */
  | {
      type: "external";
      label: string;
      source: string;
      /**
       * What the page keeps of the chosen item: `"snapshot"` (the default) its `data` too, so the page draws
       * with no call; `"reference"` only `{ id, label }`, and the host fills `data` where it draws the page
       * (`resolveSources`) while the editor reads it from the source.
       */
      store?: "snapshot" | "reference";
    }
  /** A group of named values that each follow their own field: `{ label, link }` of a menu entry. */
  | { type: "object"; label: string; fields: Record<string, ItemField> };

/**
 * A field inside an array or an object: any type except the ones that need the page's host context
 * (`image`, `action`, `payload`). It has no `group`, `perDevice`, `help` or `hidden` of its own.
 */
export type ItemField = Exclude<FieldKind, { type: "image" | "action" | "payload" }>;

/** The longest an array can be, whatever its `maxItems`. */
export const MAX_ITEMS = 100;

/** The most bytes of JSON (UTF-8) that the `data` of a chosen `external` item may hold in the page. */
export const MAX_EXTERNAL_DATA = 8000;

/** How deep the `data` of a chosen `external` item may nest: a page keeps props to 32 levels, and the value sits inside them. */
export const MAX_EXTERNAL_DATA_DEPTH = 16;

/** How deep arrays and objects may nest. */
export const MAX_FIELD_DEPTH = 3;

/** One kind of block: what it is called, what it starts with and what a person may change on it. */
export interface ComponentDef {
  /** The name a person sees. */
  label: string;
  /** The props of a new block of this kind. Each one must pass `validateProps`. */
  defaultProps: Record<string, JsonValue>;
  /**
   * The styles a new block of this kind starts with (a fill, a border, rounded corners), so a kind that is
   * a ready-made design arrives looking right and the person changes it in the same Fill, Border and Effects
   * sections every block has. Each value must be one a page may store (see `isNodeStyles`); the root-only
   * `minHeight` and `phoneMinHeight` have no place on a block. A block made before this existed has none of
   * them, as its styles are its own once it is on the page.
   */
  defaultStyles?: NodeStyles;
  /** The props a person can edit. A prop that is not here is refused by `validateProps`. */
  fields: Record<string, Field>;
  /**
   * The width and height in px a new block of this kind starts with. Without it a block is a quarter
   * of the page wide and 80 px tall. With it the block keeps exactly this size, centred across.
   */
  size?: { w: number; h: number };
  /**
   * True for a kind that is not offered when a person adds a block, because it is made another way
   * (a `Group` comes from grouping blocks). It is a kind like any other in every other respect.
   */
  hidden?: boolean;
  /** Whether other blocks can be placed inside this one. Not the same as the `children` of a node. */
  canContain: boolean;
  /** The group of the library this kind is listed under, such as "Basic". Without it, "Custom". */
  category?: string;
  /**
   * The name of an icon in the editor's own set (`text`, `img`, `shape`...), not a drawing: an editor
   * that does not know the name shows a plain one. Lowercase letters, digits and `-`.
   */
  icon?: string;
  /** Other words that find this kind when someone searches the library. */
  keywords?: readonly string[];
  /**
   * The choices the library asks for before it adds a block of this kind: its card opens a list of
   * them instead of adding at once, and the chosen one is stored in `prop`. Each choice must be a
   * value that prop's field accepts.
   */
  shapes?: { prop: string; choices: readonly string[] };
  /** One line about the kind, which the library may show and searches. */
  description?: string;
  /**
   * The prop that a person types on the block itself, by double-pressing it, instead of in a panel:
   * the name of a `text` field of this kind. `multiline` lets Enter start a new line; without it Enter
   * ends the edit. A kind without this has no editing on the block.
   */
  inlineText?: { prop: string; multiline?: boolean };
  /**
   * The prop that names a block in the Layers list: the name of a `text` field of this kind. A block
   * whose prop holds some words shows them in place of the label of its kind, so a page with many blocks
   * of one kind ("Shape", "Shape", ...) can tell them apart ("Paper", "Header band"). Empty, or no value,
   * falls back to the label.
   */
  nameProp?: string;
  /** Whether resizing keeps the width to height ratio, for a picture that must not be squashed. */
  lockRatio?: boolean;
}

/** The kinds of block that exist, by the `type` a node stores. */
export type Registry = Record<string, ComponentDef>;
