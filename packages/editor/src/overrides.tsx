import type { Field, JsonValue } from "@miditor/core";
import {
  Component,
  type ComponentProps,
  type ComponentType,
  createContext,
  type ReactElement,
  type ReactNode,
  useContext,
} from "react";
import { type HostTab, PlacementProvider } from "./advanced";
import type { ContextMenuItem } from "./ContextMenu";
import type { EditorApi } from "./control-api";
import { ApiContext } from "./control-context";
import { type HideName, HideProvider, useHiddenName } from "./hide";
import type { IconName } from "./icons";
import type { Tool } from "./store";

// Places of the editor a host can wrap or replace. Each is drawn by a slot (`OverrideSlot`) that
// looks its name up in `overrides`: without an entry it draws the editor's own part, as it always did.

/** What every component override receives besides the props of its own place. */
type Base = {
  /** The control object of the editor (see `useEditor`). */
  editor: EditorApi;
  /** The editor's own part: draw it to wrap, leave it out to replace. */
  children: ReactNode;
};

/** One tool button of the rail. */
export interface RailTool {
  id: Tool;
  name: string;
  /** A name of the editor's icons, or a node the host gave. */
  icon: IconName | ReactNode;
  /** Its panel is the one open. */
  active: boolean;
  /** Show its panel, or shut the panel if it is the one shown. */
  pick(): void;
}

/** The places a host replaces with a component. */
export interface ComponentOverrides {
  /** The bar at the top. */
  header: ComponentType<Base>;
  /** The right end of the bar: the host's `headerActions` and Save. */
  headerActions: ComponentType<Base>;
  /** The input of one property of the selected block. */
  field: ComponentType<
    Base & {
      name: string;
      field: Field;
      value: JsonValue;
      /** A new value for this property only. */
      onChange(value: JsonValue): void;
      nodeId: string;
    }
  >;
  /** The tool buttons beside the left panel. */
  rail: ComponentType<Base & { tools: readonly RailTool[] }>;
  /** The left panel. */
  panelStart: ComponentType<Base & { tool: Tool }>;
  /** The right panel: the page's settings, or the properties of the selected block. */
  panelEnd: ComponentType<Base & { mode: "page" | "block"; nodeId: string | null }>;
  /** The row of buttons under the selected block. */
  quickActions: ComponentType<Base & { disabled: boolean }>;
}

/**
 * What a host changes in the editor, by place. @experimental
 *
 * Keep the object stable (a constant or a `useMemo`): a new function for a place is a new component to
 * the editor.
 */
export interface Overrides extends Partial<ComponentOverrides> {
  /**
   * The lines of the right-click menu: given the ones the editor would show, give back the ones to show.
   */
  contextMenu?: (args: {
    editor: EditorApi;
    items: readonly ContextMenuItem[];
  }) => readonly ContextMenuItem[];
}

/** The places a host can override, by name: the one list the docs and the checks read. */
export const OVERRIDE_PLACES = [
  "header",
  "headerActions",
  "field",
  "rail",
  "panelStart",
  "panelEnd",
  "quickActions",
  "contextMenu",
] as const satisfies readonly (keyof Overrides)[];

// Fails to compile when a place is added to `Overrides` and not to the list above.
const _allPlacesListed: Exclude<keyof Overrides, (typeof OVERRIDE_PLACES)[number]> extends never
  ? true
  : never = true;
void _allPlacesListed;

export const OverridesContext = createContext<Overrides | undefined>(undefined);

type State = { failed: boolean; entry: unknown };

/**
 * Draws the host's override; if it throws, the editor's own part is drawn in its place, outside the
 * try, and one error names the place. The override is tried again when the host gives another one.
 */
export class OverrideBoundary extends Component<
  { entry: unknown; name: string; fallback: ReactNode; children: ReactNode },
  State
> {
  override state: State = { failed: false, entry: this.props.entry };

  static getDerivedStateFromError(): Partial<State> {
    return { failed: true };
  }

  static getDerivedStateFromProps(props: { entry: unknown }, state: State): Partial<State> | null {
    return props.entry === state.entry ? null : { failed: false, entry: props.entry };
  }

  override componentDidCatch(error: unknown) {
    console.error(`[miditor] the override of "${this.props.name}" threw: ${String(error)}`);
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/**
 * A place of the editor. `children` is the editor's own part; `props` are what an override of this place
 * receives besides `editor` and `children`.
 */
export function OverrideSlot<N extends keyof ComponentOverrides>({
  name,
  props,
  children,
}: {
  name: N;
  props: Omit<ComponentProps<ComponentOverrides[N]>, "editor" | "children">;
  children: ReactNode;
}): ReactElement {
  const entry = useContext(OverridesContext)?.[name];
  const editor = useContext(ApiContext);
  // A hidden place draws nothing, not even its override.
  if (useHiddenName(name)) return <>{null}</>;
  if (!entry || !editor) return <>{children}</>;
  const Override = entry as ComponentType<Record<string, unknown>>;
  return (
    <OverrideBoundary entry={entry} name={name} fallback={children}>
      <Override {...props} editor={editor}>
        {children}
      </Override>
    </OverrideBoundary>
  );
}

const isItem = (item: unknown): boolean =>
  item === "separator" ||
  (typeof item === "object" &&
    item !== null &&
    typeof (item as { label?: unknown }).label === "string" &&
    typeof (item as { onSelect?: unknown }).onSelect === "function");

/**
 * The lines of the menu after the host's `contextMenu`. Without one, or if it throws or gives back
 * something that is not a list of lines, they are the editor's own, and one error says why.
 */
export function applyContextMenu(
  override: Overrides["contextMenu"],
  editor: EditorApi,
  items: readonly ContextMenuItem[],
): readonly ContextMenuItem[] {
  if (!override) return items;
  try {
    const out = override({ editor, items });
    if (Array.isArray(out) && out.every(isItem)) return out;
    console.error(
      '[miditor] the override of "contextMenu" did not give a list of lines (a line is "separator" or { label, onSelect }); the default menu is shown',
    );
  } catch (error) {
    console.error(`[miditor] the override of "contextMenu" threw: ${String(error)}`);
  }
  return items;
}

/** What the host gave to hide and to replace, for every part below. */
export function HostContexts({
  overrides,
  hide,
  advanced,
  tabs,
  children,
}: {
  overrides: Overrides | undefined;
  hide: readonly HideName[] | undefined;
  advanced?: readonly string[] | undefined;
  tabs?: readonly HostTab[] | undefined;
  children: ReactNode;
}): ReactElement {
  return (
    <OverridesContext.Provider value={overrides}>
      <HideProvider hide={hide}>
        <PlacementProvider advanced={advanced} tabs={tabs}>
          {children}
        </PlacementProvider>
      </HideProvider>
    </OverridesContext.Provider>
  );
}
