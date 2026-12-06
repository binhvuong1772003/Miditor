import { useState } from "react";

/**
 * The text of a panel input. What a person is typing stays until the field is left or Enter is
 * pressed, whatever changes the stored value meanwhile (someone else on the page, a drag, a new
 * measure). With nothing typed, or with the typing taken back, the field follows the stored value,
 * so leaving it stores nothing over what arrived.
 */
export function useTypedText(shown: string) {
  const [typed, setTyped] = useState<{ text: string; from: string } | null>(null);
  const changed = typed !== null && typed.text !== typed.from;
  return {
    text: changed ? typed.text : shown,
    /** Whether the person typed at all since the field last showed the stored value. */
    touched: typed !== null,
    /** Whether there are words of the person that are not stored yet. */
    changed,
    type: (text: string) => setTyped((held) => ({ text, from: held?.from ?? shown })),
    /** Back to the stored value: the words were stored, refused or given up. */
    drop: () => setTyped(null),
  };
}
