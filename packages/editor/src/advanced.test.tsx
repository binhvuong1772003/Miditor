import { builtInRegistry, type ComponentDef, newNode, type TreeNode } from "@miditor/core";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EditorProvider } from "./Editor";
import { PropertiesPanel } from "./PropertiesPanel";

const noop = () => {};

const text = builtInRegistry.Text as ComponentDef;
const def: ComponentDef = {
  ...text,
  fields: { ...text.fields, note: { type: "text", label: "Layer note", group: "Layer" } },
};

const panel = (advanced: readonly string[] | undefined, tab: "design" | "advanced") =>
  renderToString(
    <EditorProvider {...(advanced ? { advanced } : {})}>
      <PropertiesPanel
        node={newNode(builtInRegistry, "Text", "t1", { w: 680, h: 788 }) as TreeNode}
        device="desktop"
        def={def}
        initialTab={tab}
        onPreview={noop}
        onCommit={noop}
        onDiscard={noop}
        onResetPhone={noop}
        onAnchor={noop}
        onRect={noop}
      />
    </EditorProvider>,
  );

describe("advanced (sections moved to the Advanced tab)", () => {
  it("keeps every section in Design when the host gives no list", () => {
    const html = panel(undefined, "design");
    for (const name of ["Background", "Border", "Effects", "Layer"]) expect(html).toContain(name);
  });

  it("takes the named sections out of Design", () => {
    const html = panel(["props.border", "props.effects", "fields.Layer"], "design");
    expect(html).toContain("Background");
    for (const name of ["Border", "Effects", "Layer note"]) expect(html).not.toContain(name);
  });

  it("draws the named sections in Advanced instead", () => {
    const html = panel(["props.border", "props.effects", "fields.Layer"], "advanced");
    for (const name of ["Border", "Effects", "Layer note"]) expect(html).toContain(name);
    expect(html).not.toContain("Background");
  });

  it("ignores a name that matches no section", () => {
    const html = panel(["props.nothing"], "design");
    for (const name of ["Background", "Border", "Effects", "Layer"]) expect(html).toContain(name);
  });
});
