import { builtInRegistry, emptyPage, type PageData } from "@miditor/core";
import fc from "fast-check";
import { describe, expect, it, vi } from "vitest";
import { redo, undo } from "../history";
import { createEditorStore } from "./create-editor-store";
import {
  documentCommands,
  type Env,
  edit,
  editAndEndDraft,
  editInLastStep,
  initialDocumentState,
  markSaved,
  saveWith,
  setDraft,
  step,
} from "./document";
import { initialSelectionState } from "./selection";
import type { DocumentState, Draft, SelectionState } from "./state";

type State = DocumentState & SelectionState;

const page = emptyPage();
const titled =
  (title: string) =>
  (p: PageData): PageData => ({ ...p, meta: { title } });
const start = (): State => ({ ...initialDocumentState(page), ...initialSelectionState("root") });
const draft: Draft = { id: "root", key: "minHeight", value: 400 };
const LIMIT = 100;
const env = (limit: number): Env => ({ limit, registry: builtInRegistry });

describe("a page just opened", () => {
  it("has nothing to undo, no draft and counts as saved", () => {
    const state = initialDocumentState(page);
    expect(state.history).toEqual({ past: [], present: page, future: [] });
    expect(state.savedPage).toBe(page);
    expect(state.draft).toBeNull();
    expect(state.waiting).toBe(false);
  });
});

describe("edit", () => {
  it("stores a change as one step", () => {
    const next = edit(start(), titled("a"), env(LIMIT));
    expect(next.history.past).toEqual([page]);
    expect(next.history.present.meta?.title).toBe("a");
  });

  it("is no step, and gives back the very state, when the change leaves the page as it was", () => {
    const state = start();
    expect(edit(state, (p) => p, env(LIMIT))).toBe(state);
  });

  it("drops the steps that went before the limit", () => {
    let state = start();
    for (const title of ["a", "b", "c", "d"]) state = edit(state, titled(title), env(2));
    expect(state.history.past).toHaveLength(2);
  });

  it("leaves the draft and the saved page alone", () => {
    const state = setDraft(start(), draft);
    const next = edit(state, titled("a"), env(LIMIT));
    expect(next.draft).toBe(draft);
    expect(next.savedPage).toBe(page);
  });

  it("is told the page of the present, not an older one", () => {
    const one = edit(start(), titled("a"), env(LIMIT));
    const seen = vi.fn((p: PageData) => p);
    edit(one, seen, env(LIMIT));
    expect(seen).toHaveBeenCalledWith(one.history.present);
  });
});

describe("editAndEndDraft", () => {
  it("stores the change and ends the draft in one go", () => {
    const next = editAndEndDraft(setDraft(start(), draft), titled("a"), env(LIMIT));
    expect(next.history.present.meta?.title).toBe("a");
    expect(next.draft).toBeNull();
  });

  it("ends the draft even when the change leaves the page as it was", () => {
    const next = editAndEndDraft(setDraft(start(), draft), (p) => p, env(LIMIT));
    expect(next.draft).toBeNull();
    expect(next.history.past).toHaveLength(0);
  });
});

describe("editInLastStep", () => {
  it("adds to the step before it instead of making a new one", () => {
    const once = edit(start(), titled("a"), env(LIMIT));
    const twice = editInLastStep(once, titled("b"), env(LIMIT));
    expect(twice.history.past).toHaveLength(1);
    expect(twice.history.present.meta?.title).toBe("b");
  });
});

describe("step", () => {
  it("goes back and forward, and drops the draft", () => {
    const state = setDraft(edit(start(), titled("a"), env(LIMIT)), draft);
    const back = step(state, undo);
    expect(back.history.present).toBe(page);
    expect(back.draft).toBeNull();
    expect(step(back, redo).history.present.meta?.title).toBe("a");
  });

  it("keeps the selection while its block is there and lets go of it when it is not", () => {
    const node = {
      id: "n1",
      type: "Container",
      props: {},
      styles: {},
      position: { mode: "flow" as const },
      children: [],
    };
    const withBlock = edit(
      start(),
      (p) => ({ ...p, root: { ...p.root, children: [node] } }),
      env(LIMIT),
    );
    const selected = { ...withBlock, selectedId: "n1", picked: ["x"] };
    const kept = step(edit(selected, titled("a"), env(LIMIT)), undo);
    expect(kept.selectedId).toBe("n1");
    expect(kept.picked).toEqual([]);
    expect(step(selected, undo).selectedId).toBeNull();
  });

  it("changes the history and the selection in one change", () => {
    const store = createEditorStore(start());
    const commands = documentCommands(store, { limit: LIMIT, registry: builtInRegistry });
    commands.edit(titled("a"));
    const listener = vi.fn();
    store.subscribe(listener);
    commands.step(undo);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("markSaved and saveWith", () => {
  it("counts the page as it is as saved", () => {
    const edited = edit(start(), titled("a"), env(LIMIT));
    expect(edited.savedPage).toBe(page);
    expect(markSaved(edited).savedPage).toBe(edited.history.present);
  });

  it("is clean again when undo brings back the page that was saved", () => {
    const saved = markSaved(edit(start(), titled("a"), env(LIMIT)));
    const away = step(edit(saved, titled("b"), env(LIMIT)), undo);
    expect(away.history.present).toBe(saved.savedPage);
  });

  it("stores what is pending first, and that page is the one counted as saved", () => {
    const state = setDraft(start(), draft);
    const next = saveWith(state, titled("a"), env(LIMIT));
    expect(next.history.present.meta?.title).toBe("a");
    expect(next.savedPage).toBe(next.history.present);
    expect(next.draft).toBeNull();
  });

  it("counts the page as saved when there is nothing pending", () => {
    const edited = edit(start(), titled("a"), env(LIMIT));
    const next = saveWith(edited, null, env(LIMIT));
    expect(next.savedPage).toBe(edited.history.present);
    expect(next.history).toBe(edited.history);
  });
});

describe("the history, whatever is done", () => {
  it("never keeps more steps than the limit and comes back to the same page by undo and redo", () => {
    fc.assert(
      fc.property(
        fc.array(fc.string({ maxLength: 4 }), { minLength: 1, maxLength: 12 }),
        fc.integer({ min: 1, max: 6 }),
        (titles, limit) => {
          let state = start();
          for (const title of titles) state = edit(state, titled(title), env(limit));
          expect(state.history.past.length).toBeLessThanOrEqual(limit);
          const end = state.history.present;
          let back = state;
          for (let i = 0; i < titles.length; i++) back = step(back, undo);
          let forth = back;
          for (let i = 0; i < titles.length; i++) forth = step(forth, redo);
          // Going back as far as the limit allows and forward again ends on the page we left.
          expect(forth.history.present).toBe(end);
        },
      ),
    );
  });
});

describe("documentCommands", () => {
  it("run the commands on the store and read the limit when they run", () => {
    const env = { limit: 1 as unknown, registry: builtInRegistry };
    const store = createEditorStore(start());
    const commands = documentCommands(store, env);
    commands.edit(titled("a"));
    commands.edit(titled("b"));
    expect(store.getState().history.past).toHaveLength(1);
    env.limit = 5;
    commands.edit(titled("c"));
    expect(store.getState().history.past).toHaveLength(2);
  });

  it("checkpoint keeps an unchanged page as a distinct undo and redo step", () => {
    const store = createEditorStore(start());
    const commands = documentCommands(store, env(LIMIT));
    const snapshot = commands.checkpoint();
    expect(snapshot).not.toBe(page);
    expect(snapshot).toEqual(page);
    expect(store.getState().history.past).toEqual([page]);
    commands.step(undo);
    expect(store.getState().history.present).toBe(page);
    commands.step(redo);
    expect(store.getState().history.present).toBe(snapshot);
  });

  it("tell nobody when the change leaves the page as it was", () => {
    const store = createEditorStore(start());
    const listener = vi.fn();
    store.subscribe(listener);
    const commands = documentCommands(store, { limit: LIMIT, registry: builtInRegistry });
    commands.edit((p) => p);
    commands.setDraft(null);
    commands.setWaiting(false);
    commands.saveWith(null);
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("initialDocumentState with steps of an earlier session", () => {
  it("puts them before and after the page, and the page is what was saved", () => {
    const page = emptyPage();
    const older = { ...emptyPage(), meta: { title: "older" } };
    const newer = { ...emptyPage(), meta: { title: "newer" } };
    const state = initialDocumentState(page, { past: [older], future: [newer] });
    expect(state.history).toEqual({ past: [older], present: page, future: [newer] });
    expect(state.savedPage).toBe(page);
  });

  it("is a history with nothing to undo when there are none", () => {
    const page = emptyPage();
    expect(initialDocumentState(page).history).toEqual({ past: [], present: page, future: [] });
  });
});
