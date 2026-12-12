import { builtInRegistry, type ComponentDef, newNode, type TreeNode } from "@miditor/core";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { HostTab } from "./advanced";
import { EditorProvider } from "./Editor";
import { PropertiesPanel } from "./PropertiesPanel";

const noop = () => {};

const text = builtInRegistry.Text as ComponentDef;
const def: ComponentDef = {
  ...text,
  fields: { ...text.fields, note: { type: "text", label: "Layer note", group: "Layer" } },
};

const panel = (advanced: readonly string[] | undefined, tab: string, tabs?: readonly HostTab[]) =>
  renderToString(
    <EditorProvider {...(advanced ? { advanced } : {})} {...(tabs ? { tabs } : {})}>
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

describe("tabs (tabs a host adds between Design and Advanced)", () => {
  const motion = (sections: string[]): HostTab[] => [{ id: "motion", label: "Motion", sections }];

  it("shows the host's tab name in the tab bar", () => {
    expect(panel(undefined, "design", motion(["fields.Layer"]))).toContain(">Motion</button>");
  });

  it("draws the named sections in the host's tab and nowhere else", () => {
    const tabs = motion(["fields.Layer"]);
    expect(panel(undefined, "motion", tabs)).toContain("Layer note");
    expect(panel(undefined, "design", tabs)).not.toContain("Layer note");
    expect(panel(undefined, "advanced", tabs)).not.toContain("Layer note");
  });

  it("leaves the other sections where they were", () => {
    const html = panel(undefined, "design", motion(["fields.Layer"]));
    for (const name of ["Background", "Border", "Effects"]) expect(html).toContain(name);
    expect(panel(undefined, "motion", motion(["fields.Layer"]))).not.toContain("Border");
  });

  it("puts a section named by both in the host's tab", () => {
    const tabs = motion(["props.border"]);
    expect(panel(["props.border"], "motion", tabs)).toContain("Border");
    expect(panel(["props.border"], "advanced", tabs)).not.toContain("Border");
  });

  it("says so when the block has nothing for the host's tab", () => {
    expect(panel(undefined, "motion", motion(["fields.Nothing"]))).toContain(
      "Nothing to set here for this block.",
    );
  });
});
