import { isNodeStyles } from "../tree/page";
import type { JsonValue } from "../tree/types";
import { MAX_FIELD_DEPTH, MAX_ITEMS, type Registry } from "./types";
import { validateProps } from "./validate-props";

/**
 * What is wrong with one kind of a registry. `type` is the kind, `key` the field, prop or flag it is
 * about when there is one. `name`: the kind has an empty name or is `Page`. `label`: no label to show.
 * `canContain`, `flag`: a value that is not a boolean. `size`: not a positive width and height.
 * `default`: a default prop that `validateProps` refuses. `field`: a field that can never accept a value.
 * `meta`: a `category`, `icon`, `keywords`, `description`, `inlineText`, `nameProp` or `shapes` (the `key`) that is not what the library can use.
 * `styles`: `defaultStyles` that a page could not store, or that holds a root-only style.
 */
export interface RegistryIssue {
  type: string;
  key?: string;
  code: "name" | "label" | "canContain" | "flag" | "size" | "default" | "field" | "meta" | "styles";
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isPositive = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value > 0;
const isCount = (value: unknown) => Number.isInteger(value) && (value as number) >= 0;
const isLabel = (value: unknown) => typeof value === "string" && value.trim() !== "";

/** A name of a section of the panel: not empty, not padded, at most 40 characters. */
const isGroupName = (value: unknown) =>
  typeof value === "string" && value !== "" && value.trim() === value && value.length <= 40;

/** Why a field could never be filled in, or `undefined` when it is a usable field. */
function fieldIsBroken(field: unknown, depth = 0): boolean {
  if (!isObject(field) || !isLabel(field.label)) return true;
  // A field inside an array or an object has no section, no phone value, no hiding of its own.
  if (depth > 0 && (field.perDevice !== undefined || field.group !== undefined)) return true;
  if (depth > 0 && field.hidden !== undefined) return true;
  if (field.perDevice !== undefined && typeof field.perDevice !== "boolean") return true;
  if (field.hidden !== undefined && typeof field.hidden !== "boolean") return true;
  if (field.group !== undefined && !isGroupName(field.group)) return true;
  if (field.help !== undefined && !(typeof field.help === "string" && field.help.length <= 200)) {
    return true;
  }
  switch (field.type) {
    case "text":
      if (field.multiline !== undefined && typeof field.multiline !== "boolean") return true;
      return field.maxLength !== undefined && !isCount(field.maxLength);
    case "number": {
      const { min, max, unit } = field;
      if (unit !== undefined && !(typeof unit === "string" && unit !== "" && unit.length <= 8)) {
        return true;
      }
      if (min !== undefined && (typeof min !== "number" || Number.isNaN(min))) return true;
      if (max !== undefined && (typeof max !== "number" || Number.isNaN(max))) return true;
      return typeof min === "number" && typeof max === "number" && min > max;
    }
    case "select":
      return (
        !Array.isArray(field.options) ||
        field.options.length === 0 ||
        field.options.some((option) => typeof option !== "string")
      );
    case "boolean":
    case "color":
    case "link":
    case "font":
      return false;
    case "image":
    case "action":
    case "payload":
      // They need the page's host context, so they are for the props of a block only.
      return depth > 0;
    case "array": {
      if (depth + 1 > MAX_FIELD_DEPTH) return true;
      const { minItems, maxItems } = field;
      if (minItems !== undefined && !isCount(minItems)) return true;
      if (maxItems !== undefined && !(isCount(maxItems) && (maxItems as number) <= MAX_ITEMS)) {
        return true;
      }
      if (typeof minItems === "number" && typeof maxItems === "number" && minItems > maxItems) {
        return true;
      }
      return fieldIsBroken(field.item, depth + 1);
    }
    case "object": {
      if (depth + 1 > MAX_FIELD_DEPTH || !isObject(field.fields)) return true;
      const entries = Object.entries(field.fields);
      return (
        entries.length === 0 ||
        entries.some(
          ([key, inner]) =>
            !/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) || fieldIsBroken(inner, depth + 1),
        )
      );
    }
    case "external":
      return (
        !(typeof field.source === "string" && /^[a-z][a-z0-9-]{0,39}$/.test(field.source)) ||
        !(field.store === undefined || field.store === "snapshot" || field.store === "reference")
      );
    case "custom":
      return !(typeof field.kind === "string" && /^[a-z][a-z0-9-]{0,39}$/.test(field.kind));
    default:
      return true;
  }
}

/**
 * What is wrong with a registry, in the order of its kinds. An empty list means it is fine. It looks
 * only at what is certain to break something later: a kind that cannot be added, a field that
 * cannot be edited, defaults that `validateProps` would refuse. It reports and never throws, so a
 * host can decide what to do with a mistake.
 */
export function validateRegistry(registry: Registry): RegistryIssue[] {
  const issues: RegistryIssue[] = [];
  for (const [type, def] of Object.entries(registry)) {
    const add = (code: RegistryIssue["code"], key?: string) =>
      issues.push(key === undefined ? { type, code } : { type, key, code });
    if (type.trim() === "" || type === "Page") add("name");
    if (!isObject(def)) {
      add("label");
      continue;
    }
    if (!isLabel(def.label)) add("label");
    if (typeof def.canContain !== "boolean") add("canContain");
    for (const flag of ["hidden", "lockRatio"] as const) {
      if (def[flag] !== undefined && typeof def[flag] !== "boolean") add("flag", flag);
    }
    if (
      def.defaultStyles !== undefined &&
      !(
        isNodeStyles(def.defaultStyles) &&
        !Object.hasOwn(def.defaultStyles, "minHeight") &&
        !Object.hasOwn(def.defaultStyles, "phoneMinHeight")
      )
    ) {
      add("styles");
    }
    if (
      def.size !== undefined &&
      !(isObject(def.size) && isPositive(def.size.w) && isPositive(def.size.h))
    ) {
      add("size");
    }
    if (
      def.category !== undefined &&
      !(
        typeof def.category === "string" &&
        def.category !== "" &&
        def.category.trim() === def.category &&
        def.category.length <= 40
      )
    ) {
      add("meta", "category");
    }
    if (
      def.icon !== undefined &&
      !(typeof def.icon === "string" && /^[a-z][a-z0-9-]{0,31}$/.test(def.icon))
    ) {
      add("meta", "icon");
    }
    if (
      def.keywords !== undefined &&
      !(
        Array.isArray(def.keywords) &&
        def.keywords.length <= 20 &&
        def.keywords.every(
          (word) => typeof word === "string" && word.trim() !== "" && word.length <= 40,
        )
      )
    ) {
      add("meta", "keywords");
    }
    if (
      def.description !== undefined &&
      !(typeof def.description === "string" && def.description.length <= 200)
    ) {
      add("meta", "description");
    }
    if (def.shapes !== undefined) {
      // The card asks for one of the choices and puts it in `prop`, so the choices must be values
      // that field accepts: a `select` field of this kind, with every choice among its options.
      const { shapes } = def;
      const prop = isObject(shapes) && typeof shapes.prop === "string" ? shapes.prop : undefined;
      const field =
        prop !== undefined && isObject(def.fields) && Object.hasOwn(def.fields, prop)
          ? def.fields[prop]
          : undefined;
      const options =
        isObject(field) && field.type === "select" && Array.isArray(field.options)
          ? field.options
          : undefined;
      const usable =
        options !== undefined &&
        isObject(shapes) &&
        Array.isArray(shapes.choices) &&
        shapes.choices.length > 0 &&
        shapes.choices.length <= 100 &&
        shapes.choices.every((choice) => typeof choice === "string" && options.includes(choice));
      if (!usable) add("meta", "shapes");
    }
    if (def.inlineText !== undefined) {
      const { inlineText: edit, fields: declared } = def;
      const field =
        isObject(edit) &&
        typeof edit.prop === "string" &&
        isObject(declared) &&
        Object.hasOwn(declared, edit.prop)
          ? declared[edit.prop]
          : undefined;
      const ok =
        isObject(field) &&
        field.type === "text" &&
        isObject(edit) &&
        (edit.multiline === undefined || typeof edit.multiline === "boolean");
      if (!ok) add("meta", "inlineText");
    }
    if (def.nameProp !== undefined) {
      const { nameProp, fields: declared } = def;
      const field =
        typeof nameProp === "string" && isObject(declared) && Object.hasOwn(declared, nameProp)
          ? declared[nameProp]
          : undefined;
      if (!isObject(field) || field.type !== "text") add("meta", "nameProp");
    }
    const fields = isObject(def.fields) ? def.fields : {};
    if (!isObject(def.fields)) add("field");
    for (const [name, field] of Object.entries(fields)) {
      if (fieldIsBroken(field)) add("field", name);
    }
    if (!isObject(def.defaultProps)) {
      add("default");
    } else if (isObject(def.fields)) {
      for (const issue of validateProps(def, def.defaultProps as Record<string, JsonValue>)) {
        add("default", issue.key);
      }
    }
  }
  return issues;
}
