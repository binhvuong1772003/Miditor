import { builtInRegistry, type ComponentDef, emptyPage, SHAPE_NAMES } from "@miditor/core";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BlocksPanel } from "./BlocksPanel";
import { createApi, type EditorApi } from "./control-api";
import { ControlProvider } from "./control-context";
import { OverridesContext } from "./overrides";
import { PropFields } from "./PropFields";
import { ShapePicker } from "./ShapePicker";
import {
  createEditorStore,
  type EditorState,
  initialDocumentState,
  initialHostState,
  initialSelectionState,
  initialSourcesState,
  initialViewState,
  StoreProvider,
} from "./store";

const card = { prop: "shape", choices: SHAPE_NAMES } as const;

const page = emptyPage();
const store = () =>
  createEditorStore<EditorState>({
    ...initialViewState({ narrow: false }),
    ...initialSelectionState(page.root.id),
    ...initialDocumentState(page),
    ...initialHostState({ hostStatus: undefined, hasSave: false }),
    ...initialSourcesState(),
  });
const api: EditorApi = createApi({
  run: (() => true) as never,
  getState: store().getState,
  save: async () => true,
  addBlock: () => {},
  fit: () => {},
  checkSources: async () => {},
  historyLimit: () => 100,
  alive: () => true,
});
const draw = (part: ReactNode) =>
  renderToString(<StoreProvider store={store()}>{part}</StoreProvider>);

/** The card of one shape in the picker, from its mark to the next one. */
const sliceOf = (html: string, shape: string) => {
  const from = html.indexOf(`data-shape="${shape}"`);
  return from < 0 ? "" : html.slice(from, from + 400);
};

describe("ShapePicker", () => {
  it("shows every shape as a button that draws that shape", () => {
    const html = renderToString(
      <ShapePicker name="Shape" card={card} onPick={() => {}} onClose={() => {}} />,
    );
    expect(html.match(/data-shape="/g)).toHaveLength(SHAPE_NAMES.length);
    expect(sliceOf(html, "diamond")).toContain("clip-path:polygon");
    expect(sliceOf(html, "pill")).toContain("border-radius:9999px");
    expect(sliceOf(html, "crescent")).toContain("mask-image");
  });

  it("names every shape, so a screen reader says which one is which", () => {
    const html = renderToString(
      <ShapePicker name="Shape" card={card} onPick={() => {}} onClose={() => {}} />,
    );
    expect(html).toContain('aria-label="Diamond"');
    expect(html).toContain('aria-label="Crescent"');
    expect(html).toContain('aria-label="Choose a shape for Shape"');
    expect(html).toContain("Back to the blocks");
    expect(html).toContain("Rounded square");
  });

  it("turns every shape off when the block cannot be added", () => {
    const html = renderToString(
      <ShapePicker name="Shape" card={card} onPick={() => {}} onClose={() => {}} disabled />,
    );
    expect(html.match(/<button[^>]*data-shape="[^"]+"[^>]*disabled/g)).toHaveLength(
      SHAPE_NAMES.length,
    );
  });
});

describe("the library card of a kind that asks for a shape", () => {
  it("says it opens a screen of shapes, rather than adding at once", () => {
    const html = draw(<BlocksPanel registry={builtInRegistry} disabled={false} onAdd={() => {}} />);
    expect(html).toContain("Choose a shape for Shape");
    // Every other kind adds at once, so no card opens anything.
    expect(html).not.toContain("aria-expanded");
  });
});

describe("PropFields", () => {
  it("does not draw a field whose value is chosen before the block is added", () => {
    const def: ComponentDef = {
      label: "Heart",
      canContain: false,
      defaultProps: {},
      fields: {
        shape: {
          type: "select",
          label: "Shape chosen earlier",
          options: ["a", "b"],
          hidden: true,
        },
        fill: { type: "color", label: "Fill" },
      },
    };
    const html = renderToString(
      <ControlProvider api={api}>
        <OverridesContext.Provider value={undefined}>
          <PropFields def={def} props={{}} onChange={() => {}} nodeId="n1" />
        </OverridesContext.Provider>
      </ControlProvider>,
    );
    expect(html).not.toContain("Shape chosen earlier");
    expect(html).toContain("Fill");
  });
});
