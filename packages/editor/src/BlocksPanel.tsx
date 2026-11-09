import { libraryOf, type NewNodeOverrides, type Registry } from "@miditor/core";
import { Fragment, useId, useRef, useState } from "react";
import styles from "./BlocksPanel.module.css";
import { useT } from "./i18n/context";
import { Icon, type IconName, isIconName } from "./icons";
import { useRenders } from "./perf";
import { usePermissions } from "./permissions-context";
import { ShapePicker } from "./ShapePicker";
import { useEditorState } from "./store";
import { mayAdd } from "./store/permissions";
import { useBlockDrag } from "./useBlockDrag";

export interface BlocksPanelProps {
  registry: Registry;
  /** Blocks cannot be added from this screen (the phone), so the cards are off. */
  disabled: boolean;
  /** A kind was chosen: add a block of it, with these values instead of the defaults when it asks for a shape. */
  onAdd: (type: string, overrides?: NewNodeOverrides) => void;
  /** A card is being dragged: where the pointer is now, or `null` when the drag is over. */
  onDragMove?: ((type: string, point: { x: number; y: number } | null) => void) | undefined;
  /** A card was dropped here, in screen px. Not called when the drag is cancelled with Esc. */
  onDrop?:
    | ((type: string, point: { x: number; y: number }, input?: { alt: boolean }) => void)
    | undefined;
}

/** The icon of a kind: the one it names when the editor has it, or a plain box. */
const iconFor = (name: string | undefined): IconName => (name && isIconName(name) ? name : "box");

/**
 * The library of blocks: a search box and the kinds of the registry in groups, each a card that adds
 * a block when it is pressed. Which kinds there are, their groups and icons come from the registry.
 * A kind that asks for a shape (see `ComponentDef.shapes`) opens the list of them instead.
 */
export function BlocksPanel({ registry, disabled, onAdd, onDragMove, onDrop }: BlocksPanelProps) {
  useRenders("blocks");
  const t = useT();
  const [query, setQuery] = useState("");
  // The kind whose list of shapes is open; at most one at a time.
  const [shapesOpen, setShapesOpen] = useState<string | null>(null);
  // The card of each kind, so a list that closes hands the keyboard back to the card that opened it.
  const cards = useRef(new Map<string, HTMLButtonElement>());
  const closeShapes = () => {
    const open = shapesOpen;
    setShapesOpen(null);
    if (open) cards.current.get(open)?.focus();
  };
  const searchId = useId();
  const groups = libraryOf(registry, query);
  const nothing = groups.length === 0;
  const why = disabled ? t("blocks.disabled") : undefined;
  // A card puts its block on the page when nothing else is selected, so the page is asked.
  const root = useEditorState((state) => state.history.present.root);
  const permissions = usePermissions();
  const mayAddOf = (kind: string) => mayAdd(permissions, root, kind);
  const drag = useBlockDrag({ onDragMove, onDrop }, (type) => !disabled && mayAddOf(type));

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
          onChange={(event) => {
            setQuery(event.target.value);
            // The list belongs to the card that opened it; a search that hides that card closes the list.
            setShapesOpen(null);
          }}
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
                <Fragment key={type}>
                  <button
                    type="button"
                    className={styles.card}
                    disabled={off}
                    ref={(element) => {
                      if (element) cards.current.set(type, element);
                      else cards.current.delete(type);
                    }}
                    // A card that asks for a shape opens a list instead of adding; the arrow says so.
                    aria-expanded={shapes ? shapesOpen === type : undefined}
                    title={
                      why ??
                      (shapes
                        ? t("blocks.chooseShape", { name: def.label })
                        : (def.description ?? t("blocks.add", { name: def.label })))
                    }
                    onPointerDown={(event) =>
                      drag.press(event, type, { label: def.label, icon: iconFor(def.icon) })
                    }
                    onClick={() => {
                      if (drag.wasDragged()) return;
                      if (shapes) {
                        setShapesOpen(shapesOpen === type ? null : type);
                        return;
                      }
                      onAdd(type);
                    }}
                  >
                    <Icon name={iconFor(def.icon)} size={20} />
                    {def.label}
                  </button>
                  {shapes && shapesOpen === type && (
                    <ShapePicker
                      name={def.label}
                      card={shapes}
                      disabled={off}
                      onClose={closeShapes}
                      onPick={(choice) => {
                        closeShapes();
                        onAdd(type, { props: { [shapes.prop]: choice } });
                      }}
                    />
                  )}
                </Fragment>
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
