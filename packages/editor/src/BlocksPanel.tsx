import { type ComponentDef, libraryOf, type NewNodeOverrides, type Registry, shapeGeometry } from "@miditor/core";
import { useEffect, useId, useRef, useState } from "react";
import styles from "./BlocksPanel.module.css";
import { useT } from "./i18n/context";
import { Icon, type IconName, isIconName } from "./icons";
import { useRenders } from "./perf";
import { usePermissions } from "./permissions-context";
import { ShapePicker } from "./ShapePicker";
import { useEditorState } from "./store";
import { mayAdd } from "./store/permissions";
import { useBlockDrag } from "./useBlockDrag";
import type { DragPreviewBounds } from "./block-drag";

export interface BlocksPanelProps {
  registry: Registry;
  /** Blocks cannot be added from this screen (the phone), so the cards are off. */
  disabled: boolean;
  /** A kind was chosen: add a block of it, with these values instead of the defaults when it asks for a shape. */
  onAdd: (type: string, overrides?: NewNodeOverrides) => void;
  dropSurface?: Element | null | undefined;
  /** A card is being dragged: where the pointer is now, or `null` when the drag is over. */
  onDragMove?: ((type: string, point: { x: number; y: number } | null, anchor?: { x: number; y: number }, overrides?: NewNodeOverrides, alt?: boolean) => DragPreviewBounds | void) | undefined;
  /** A card was dropped here, in screen px, with the values it carried. Not called when the drag is cancelled with Esc. */
  onDrop?:
    | ((
        type: string,
        point: { x: number; y: number },
        input?: { alt: boolean; anchor?: { x: number; y: number } },
        overrides?: NewNodeOverrides,
      ) => void)
    | undefined;
}

/** The icon of a kind: the one it names when the editor has it, or a plain box. */
const iconFor = (name: string | undefined): IconName => (name && isIconName(name) ? name : "box");

function BlockArtwork({ type, def, shape }: { type: string; def: ComponentDef; shape?: string }) {
  const props = def.defaultProps as Record<string, unknown>;
  if (type === "Text") return <div className={styles.dragText} style={{ color: String(props.color ?? "#111"), fontSize: Number(props.size ?? 24), fontWeight: props.bold ? 700 : 400, fontStyle: props.italic ? "italic" : "normal", textDecoration: props.underline ? "underline" : "none", justifyContent: props.align === "left" ? "flex-start" : props.align === "right" ? "flex-end" : "center" }}>{String(props.text ?? def.label)}</div>;
  if (type === "Button") return <div className={styles.dragButton} style={{ background: String(props.fill ?? "#111"), color: String(props.textColor ?? "#fff"), borderRadius: props.shape === "pill" ? 999 : props.shape === "square" ? 0 : 8, fontSize: Number(props.size ?? 16) }}>{String(props.label ?? def.label)}</div>;
  if (type === "Shape") return <div className={styles.dragShape} style={{ ...shapeGeometry(shape ?? String(props.shape ?? "rectangle")), background: String(props.fill ?? "#cbd5e1") }} />;
  return <div className={styles.dragBox} style={def.canContain ? undefined : { borderStyle: "solid" }}><Icon name={iconFor(def.icon)} size={24} /><span>{def.label}</span></div>;
}

/**
 * The library of blocks: a search box and the kinds of the registry in groups, each a card that adds
 * a block when it is pressed. Which kinds there are, their groups and icons come from the registry.
 * A kind that asks for a shape (see `ComponentDef.shapes`) opens a screen of them in place of the
 * library, and leaves it again once one is chosen or the back button is pressed.
 */
export function BlocksPanel({ registry, disabled, onAdd, onDragMove, onDrop, dropSurface }: BlocksPanelProps) {
  useRenders("blocks");
  const t = useT();
  const [query, setQuery] = useState("");
  // The kind whose screen of shapes is showing; at most one at a time.
  const [shapesOpen, setShapesOpen] = useState<{
    type: string;
    name: string;
    icon: IconName;
    card: NonNullable<ComponentDef["shapes"]>;
  } | null>(null);
  // The card of each kind, so leaving the screen hands the keyboard back to the card that opened it.
  const cards = useRef(new Map<string, HTMLButtonElement>());
  const [returnTo, setReturnTo] = useState<string | null>(null);
  const closeShapes = () => {
    if (shapesOpen) setReturnTo(shapesOpen.type);
    setShapesOpen(null);
  };
  const searchId = useId();
  const root = useEditorState((state) => state.history.present.root);
  const permissions = usePermissions();
  const mayAddOf = (kind: string) => mayAdd(permissions, root, kind);
  const drag = useBlockDrag({ onDragMove, onDrop }, (type) => !disabled && mayAddOf(type), dropSurface);
  // The library is drawn again after the screen closes, so the card takes focus once it is back.
  useEffect(() => {
    if (returnTo === null || shapesOpen !== null) return;
    cards.current.get(returnTo)?.focus();
    setReturnTo(null);
  }, [returnTo, shapesOpen]);

  if (shapesOpen) {
    const { type, name, icon, card } = shapesOpen;
    return (
      <>
        <ShapePicker
          name={name}
          card={card}
          disabled={disabled || !mayAddOf(type)}
          onClose={closeShapes}
          // A thumbnail can be dragged out of the list onto the page, like a card of the library.
          onPress={(event, choice, label) =>
            drag.press(event, type, { label, icon }, {
              source: event.currentTarget.querySelector<HTMLElement>("[data-shape-artwork]") ?? event.currentTarget,
              preview: <BlockArtwork type={type} def={registry[type]!} shape={choice} />,
              overrides: { props: { [card.prop]: choice } },
            })
          }
          onPick={(choice) => {
            if (drag.wasDragged()) return;
            closeShapes();
            onAdd(type, { props: { [card.prop]: choice } });
          }}
        />
        {drag.ghost}
      </>
    );
  }

  const groups = libraryOf(registry, query);
  const nothing = groups.length === 0;
  const why = disabled ? t("blocks.disabled") : undefined;

  return (
    <div className={styles.panel}>
      <label className={styles.search} htmlFor={searchId}>
        <Icon name="search" />
        <input
          id={searchId}
          type="search"
          placeholder={t("blocks.search")}
          aria-label={t("blocks.search")}
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      {groups.map((group) => (
        <section key={group.category} className={styles.group} aria-label={group.category}>
          <h3 className={styles.heading}>{group.category}</h3>
          <div className={styles.grid}>
            {group.items.map(({ type, def }) => {
              const shapes = def.shapes;
              const off = disabled || !mayAddOf(type);
              return (
                <button
                  key={type}
                  type="button"
                  className={styles.card}
                  disabled={off}
                  ref={(element) => {
                    if (element) cards.current.set(type, element);
                    else cards.current.delete(type);
                  }}
                  // A card that asks for a shape opens a screen of them instead of adding.
                  title={
                    why ??
                    (shapes
                      ? t("blocks.chooseShape", { name: def.label })
                      : (def.description ?? t("blocks.add", { name: def.label })))
                  }
                  onPointerDown={(event) =>
                    drag.press(event, type, { label: def.label, icon: iconFor(def.icon) }, {
                      source: event.currentTarget,
                      preview: <BlockArtwork type={type} def={def} />,
                    })
                  }
                  onClick={() => {
                    if (drag.wasDragged()) return;
                    if (shapes) {
                      setShapesOpen({
                        type,
                        name: def.label,
                        icon: iconFor(def.icon),
                        card: shapes,
                      });
                      return;
                    }
                    onAdd(type);
                  }}
                >
                  <Icon name={iconFor(def.icon)} size={20} />
                  {def.label}
                </button>
              );
            })}
          </div>
        </section>
      ))}
      {drag.ghost}
      {nothing && <p className={styles.empty}>No block matches “{query.trim()}”.</p>}
    </div>
  );
}
