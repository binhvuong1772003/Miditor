import { migratePage, type PageData } from "@miditor/core";
import type { Notifier } from "./store/notifier";

/**
 * Shows a page that was changed outside the editor. The order matters: a change of this editor that
 * still waits for its delayed `onChange` goes to the host first, so it is neither lost nor sent later
 * as the page without the outside change; then the new page is made known, so it is not sent back.
 * `false`, and nothing changes, for what cannot be opened as a page.
 */
export function applyExternalPage(
  page: PageData,
  editor: {
    store: { getState(): { history: { present: PageData } } };
    notifier: Notifier<PageData>;
    receive(page: PageData): void;
  },
): boolean {
  const opened = migratePage(page);
  if (!opened.ok) return false;
  editor.notifier.push(editor.store.getState().history.present);
  editor.notifier.flush();
  editor.notifier.remember(opened.page);
  editor.receive(opened.page);
  return true;
}
