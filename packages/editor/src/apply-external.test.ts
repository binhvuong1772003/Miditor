import {
  builtInRegistry,
  emptyPage,
  insertNode,
  newNode,
  type PageData,
  type TreeNode,
} from "@miditor/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyExternalPage } from "./apply-external";
import { createEditorStore } from "./store/create-editor-store";
import { documentCommands, type Env, initialDocumentState } from "./store/document";
import { createNotifier } from "./store/notifier";
import { initialSelectionState, selectManyLast, selectOnly } from "./store/selection";
import type { DocumentState, SelectionState } from "./store/state";

const SIZE = { w: 680, h: 788 };
const text = (id: string, value = id) =>
  newNode(builtInRegistry, "Text", id, SIZE, { props: { text: value } }) as TreeNode;
const pageWith = (...nodes: TreeNode[]): PageData => {
  const page = emptyPage();
  return { ...page, root: nodes.reduce((root, node) => insertNode(root, "root", node), page.root) };
};

function setup(page: PageData, wait = 0) {
  const store = createEditorStore<DocumentState & SelectionState>({
    ...initialSelectionState("root"),
    ...initialDocumentState(page),
  });
  const onAction = vi.fn();
  const env: Env = { limit: 100, registry: builtInRegistry, onAction };
  const documents = documentCommands(store, env);
  const onChange = vi.fn();
  const notifier = createNotifier<PageData>(page, onChange, () => {});
  notifier.configure({ wait });
  const apply = (next: PageData) =>
    applyExternalPage(next, { store, notifier, receive: documents.receive });
  const edit = (id: string) =>
    documents.edit((now) => ({ ...now, root: insertNode(now.root, "root", text(id)) }));
  return {
    store,
    documents,
    notifier,
    onChange,
    onAction,
    apply,
    edit,
    state: () => store.getState(),
  };
}
const ids = (page: PageData) => page.root.children.map((child) => child.id);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("applyExternalPage", () => {
  it("shows the page without a step, and forgets the steps there were", () => {
    const editor = setup(pageWith(text("a")));
    editor.edit("b");
    expect(editor.apply(pageWith(text("a"), text("b"), text("c")))).toBe(true);
    expect(ids(editor.state().history.present)).toEqual(["a", "b", "c"]);
    expect(editor.state().history.past).toEqual([]);
    expect(editor.state().history.future).toEqual([]);
  });

  it("tells the host nothing about the page it gave", () => {
    const editor = setup(pageWith(text("a")));
    editor.apply(pageWith(text("a"), text("z")));
    editor.notifier.push(editor.state().history.present);
    vi.runAllTimers();
    expect(editor.onChange).not.toHaveBeenCalled();
    expect(editor.onAction).not.toHaveBeenCalled();
  });

  it("gives the host a change still waiting before it swaps, and never again", () => {
    const editor = setup(pageWith(text("a")), 500);
    editor.edit("mine");
    editor.apply(pageWith(text("a"), text("mine"), text("theirs")));
    expect(editor.onChange).toHaveBeenCalledTimes(1);
    expect(ids(editor.onChange.mock.calls[0]?.[0] as PageData)).toEqual(["a", "mine"]);
    editor.notifier.push(editor.state().history.present);
    vi.runAllTimers();
    expect(editor.onChange).toHaveBeenCalledTimes(1);
  });

  it("keeps the selection of blocks that are still there", () => {
    const editor = setup(pageWith(text("a"), text("b"), text("c")));
    editor.store.setState((state) => selectManyLast(state, ["b", "c", "a"], "root"));
    editor.apply(pageWith(text("a"), text("c")));
    expect(editor.state().selectedId).toBe("a");
    expect(editor.state().picked).toEqual(["c"]);
    editor.store.setState((state) => selectOnly(state, "a", "root"));
    editor.apply(pageWith(text("c")));
    expect(editor.state().selectedId).toBeNull();
  });

  it("keeps what is being typed in a panel only while its block is there", () => {
    const editor = setup(pageWith(text("a"), text("b")));
    const draft = { id: "a", key: "prop" as const, name: "text", value: "đang gõ" };
    editor.documents.setDraft(draft);
    editor.apply(pageWith(text("a", "mới"), text("b")));
    expect(editor.state().draft).toEqual(draft);
    editor.apply(pageWith(text("b")));
    expect(editor.state().draft).toBeNull();
  });

  it("keeps a page that was saved as saved, and one that was not as not", () => {
    const editor = setup(pageWith(text("a")));
    editor.apply(pageWith(text("a"), text("b")));
    expect(editor.state().savedPage).toBe(editor.state().history.present);
    editor.edit("mine");
    editor.apply(pageWith(text("a")));
    expect(editor.state().savedPage).not.toBe(editor.state().history.present);
  });

  it("changes nothing for something that is not a page", () => {
    const editor = setup(pageWith(text("a")));
    const before = editor.state();
    expect(editor.apply({ nonsense: true } as unknown as PageData)).toBe(false);
    expect(editor.state()).toBe(before);
  });
});
