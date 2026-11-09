import { type ComponentDef, shapeGeometry } from "@miditor/core";
import { useId } from "react";
import styles from "./BlocksPanel.module.css";
import { useT } from "./i18n/context";
import { Icon } from "./icons";

export interface ShapePickerProps {
  /** The name of the kind being added, which the heading carries. */
  name: string;
  /** What the kind asks for: the prop the choice goes in, and the choices to offer. */
  card: NonNullable<ComponentDef["shapes"]>;
  /** A shape was chosen. */
  onPick: (choice: string) => void;
  /** The list was dismissed without a choice. */
  onClose: () => void;
  /** Blocks cannot be added from this screen, so every shape is off. */
  disabled?: boolean;
}

/** The first letter in capitals, for a stored choice a host gave no name to. */
const nice = (word: string) => (word[0]?.toUpperCase() ?? "") + word.slice(1);

/**
 * The shapes a kind can be added as, drawn with the same geometry the block will be drawn with, so
 * what a person presses is what lands on the page. A choice adds the block; Esc or the cross closes
 * the list without adding anything.
 */
export function ShapePicker({ name, card, onPick, onClose, disabled }: ShapePickerProps) {
  const t = useT();
  const labelId = useId();
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Esc closes the list from anywhere inside it
    <div
      className={styles.picker}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <div className={styles.pickerHead}>
        <span id={labelId}>{t("blocks.chooseShape", { name })}</span>
        <button
          type="button"
          className={styles.pickerClose}
          aria-label={t("blocks.closeShapes")}
          title={t("blocks.closeShapes")}
          onClick={onClose}
        >
          <Icon name="x" size={14} />
        </button>
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would bring its own border and spacing */}
      <div className={styles.pickerGrid} role="group" aria-labelledby={labelId}>
        {card.choices.map((choice) => {
          // The host may name the stays (`shape.diamond`); without a name, the id in capitals reads fine.
          const label = t.or(`shape.${choice}`, nice(choice));
          return (
            <button
              key={choice}
              type="button"
              className={styles.shape}
              data-shape={choice}
              aria-label={label}
              title={label}
              disabled={disabled}
              onClick={() => onPick(choice)}
            >
              <span aria-hidden="true" className={styles.shapeFace} style={shapeGeometry(choice)} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
