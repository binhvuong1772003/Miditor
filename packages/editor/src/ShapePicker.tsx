import { type ComponentDef, shapeGeometry } from "@miditor/core";
import type { PointerEvent } from "react";
import styles from "./BlocksPanel.module.css";
import { useT } from "./i18n/context";
import { en, type MessageKey } from "./i18n/en";
import { Icon } from "./icons";

export interface ShapePickerProps {
  /** The name of the kind being added, which the screen is named after. */
  name: string;
  /** What the kind asks for: the prop the choice goes in, and the choices to offer. */
  card: NonNullable<ComponentDef["shapes"]>;
  /** A shape was chosen. */
  onPick: (choice: string) => void;
  /** A thumbnail was pressed: it can be dragged out of the list and dropped on the page. */
  onPress?: ((event: PointerEvent<HTMLElement>, choice: string, label: string) => void) | undefined;
  /** The screen was left without a choice. */
  onClose: () => void;
  /** Blocks cannot be added from this screen, so every shape is off. */
  disabled?: boolean;
}

/** The first letter in capitals, for a stored choice a host gave no name to. */
const nice = (word: string) => (word[0]?.toUpperCase() ?? "") + word.slice(1);

/** The name of a shape: the editor's English when it knows one, the id in capitals otherwise. */
const shapeName = (choice: string) => {
  const key = `shape.${choice}`;
  return Object.hasOwn(en, key) ? en[key as MessageKey] : nice(choice);
};

/**
 * The screen that asks which shape a kind is added as, shown in place of the library while it is open:
 * every shape drawn with the geometry the block will be drawn with, beside its name. A choice adds the
 * block and goes back; the back button and Esc go back without adding anything.
 */
export function ShapePicker({ name, card, onPick, onPress, onClose, disabled }: ShapePickerProps) {
  const t = useT();
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Esc leaves the screen from anywhere inside it
    <div
      className={styles.picker}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <header className={styles.pickerHead}>
        <button
          type="button"
          className={styles.pickerBack}
          aria-label={t("blocks.back")}
          title={t("blocks.back")}
          // biome-ignore lint/a11y/noAutofocus: the screen stands in for the library, so the keyboard moves into it
          autoFocus
          onClick={onClose}
        >
          <Icon name="chevronLeft" size={16} />
        </button>
        <h3 className={styles.pickerTitle}>{name}</h3>
        <span className={styles.pickerCount} aria-hidden="true">
          {card.choices.length}
        </span>
      </header>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would bring its own border and spacing */}
      <div
        className={styles.pickerGrid}
        role="group"
        aria-label={t("blocks.chooseShape", { name })}
      >
        {card.choices.map((choice) => {
          const label = t.or(`shape.${choice}`, shapeName(choice));
          return (
            <button
              key={choice}
              type="button"
              className={styles.shape}
              data-shape={choice}
              aria-label={label}
              title={label}
              disabled={disabled}
              onPointerDown={(event) => onPress?.(event, choice, label)}
              onClick={() => onPick(choice)}
            >
              <span className={styles.shapeTile} aria-hidden="true">
                <span data-shape-artwork className={styles.shapeFace} style={shapeGeometry(choice)} />
              </span>
              <span className={styles.shapeName}>{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
