import {
  type NewNodeOverrides,
  parentOf,
  type Registry,
  type SavedTheme,
  savedFrom,
} from "@miditor/core";
import { type ChangeEvent, useRef, useState } from "react";
import { BlocksPanel } from "./BlocksPanel";
import { useEditor } from "./control-context";
import type { EditorProps } from "./Editor";
import styles from "./Editor.module.css";
import { type HideName, useHidden, useVisibleTool } from "./hide";
import { type HostTool, usableTools } from "./host-tool";
import { ImagesPanel } from "./ImagesPanel";
import { useT } from "./i18n/context";
import { type LibraryImage, usableImages } from "./images";
import { LayersPanel } from "./LayersPanel";
import { OverrideSlot } from "./overrides";
import { usePermissions } from "./permissions-context";
import { type Tool, useEditorState, useSelectionCommands } from "./store";
import { mayAdd } from "./store/permissions";
import { ThemesPanel } from "./ThemesPanel";
import { usableThemes } from "./themes";
import { fitPicture, pictureSize, uploadMessage, uploadPicture } from "./upload-image";
import { useBlockDrag } from "./useBlockDrag";
import type { DragAnchor, DragPreviewBounds, DragPreviewOptions } from "./block-drag";

type Point = { x: number; y: number };

export interface StartPanelProps {
  /** The blocks as the person reads them (their names in the editor's language). */
  registry: Registry;
  config: EditorProps["config"];
  /** Add a block of this kind, as a press on a card or a picture does. */
  onAddBlock: (kind: string, overrides?: NewNodeOverrides) => void;
  /** A card is over the page (`point`), or has left it (`null`). */
  onDragMove: (kind: string, point: Point | null, anchor?: DragAnchor, overrides?: NewNodeOverrides, alt?: boolean) => DragPreviewBounds | void;
  /** A card was let go at `point` on the screen. */
  onDrop: (
    kind: string,
    point: Point,
    input?: { alt: boolean; anchor?: DragAnchor },
    overrides?: NewNodeOverrides,
  ) => void;
  /** Put the colours and font of a theme on the page. */
  onApplyTheme: (theme: SavedTheme) => void;
  /** A row of the Layers tool was dragged: block `id` goes into `parentId` at `index`. */
  onMoveLayer: (id: string, parentId: string, index: number) => void;
  onUngroupLayer?: (() => void) | undefined;
  onRenameLayer?: ((id: string, prop: string, name: string) => void) | undefined;
  dropSurface?: Element | null | undefined;
}

/** The Layers tool: every block of the page as a list, to select from. */
export function LayersTool({
  registry,
  onMoveLayer,
  onUngroupLayer,
  onRenameLayer,
}: Pick<StartPanelProps, "registry" | "onMoveLayer" | "onUngroupLayer" | "onRenameLayer">) {
  const selecting = useSelectionCommands();
  const onPhone = useEditorState((state) => state.frame === "phone");
  const data = useEditorState((state) => state.history.present);
  const selectedId = useEditorState((state) => state.selectedId);
  const picked = useEditorState((state) => state.picked);
  const hoverId = useEditorState((state) => state.hoverId);

  /**
   * A line of the layers list was pressed: select that block, or with Shift, Ctrl or Cmd add it to the
   * ones selected when it is in the same block as the selected one (the blocks that can be grouped).
   */
  const pickFromLayers = (id: string, parentId: string, add: boolean) => {
    selecting.setHover(null);
    if (
      add &&
      selectedId &&
      id !== selectedId &&
      parentOf(data.root, selectedId)?.id === parentId
    ) {
      selecting.togglePick(id);
      return;
    }
    selecting.selectOnly(id, parentId);
  };

  return (
    <LayersPanel
      root={data.root}
      registry={registry}
      selectedId={selectedId}
      picked={picked}
      hoverId={hoverId}
      onSelect={pickFromLayers}
      onHover={selecting.setHover}
      onMove={onMoveLayer}
      onUngroup={onUngroupLayer}
      onRename={onRenameLayer}
      disabled={onPhone}
    />
  );
}

/** The Images tool: the host's library, and an upload when the host gave one. */
export function ImagesTool({ config, onAddBlock, onDragMove, onDrop, dropSurface }: Pick<StartPanelProps, "config" | "onAddBlock" | "onDragMove" | "onDrop" | "dropSurface">) {
  const t = useT();
  const onPhone = useEditorState((state) => state.frame === "phone");
  const root = useEditorState((state) => state.history.present.root);
  const permissions = usePermissions();
  const drag = useBlockDrag({ onDragMove, onDrop }, (kind) => !onPhone && mayAdd(permissions, root, kind), dropSurface);
  const chooser = useRef<HTMLInputElement>(null);
  const [adding, setAdding] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  // After an upload the editor may have moved on, so the block is added by the newest `onAddBlock`.
  const latestAdd = useRef(onAddBlock);
  latestAdd.current = onAddBlock;

  /** Upload the chosen picture, then add an `Image` block that already shows it, in its own proportions. */
  const addPicture = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    const upload = config?.uploadImage;
    if (!file || !upload) return;
    setAdding({ busy: true, error: null });
    const result = await uploadPicture(file, upload);
    if (!result.ok) {
      setAdding({ busy: false, error: uploadMessage(t, result) });
      return;
    }
    if (config?.addUploadedImage === false) {
      setAdding({ busy: false, error: null });
      return;
    }
    const natural = await pictureSize(result.url);
    const size = natural && fitPicture(natural);
    latestAdd.current("Image", { props: { src: result.url }, ...(size ? { size } : {}) });
    setAdding({ busy: false, error: null });
  };

  /** Add a picture of the host's library as an `Image` block, in its own proportions. */
  const addLibraryImage = async (image: LibraryImage) => {
    const natural =
      image.width && image.height
        ? { w: image.width, h: image.height }
        : await pictureSize(image.url);
    const size = natural && fitPicture(natural);
    latestAdd.current("Image", {
      props: { src: image.url, ...(image.name ? { alt: image.name } : {}) },
      ...(size ? { size } : {}),
    });
  };

  return (
    <>
      <input ref={chooser} type="file" accept="image/*" hidden onChange={addPicture} />
      <ImagesPanel
        disabled={onPhone}
        images={usableImages(config?.images)}
        onAdd={addLibraryImage}
        wasDragged={drag.wasDragged}
        onDragStart={(event, image, source) => {
          const naturalThumb = !image.thumb || image.thumb === image.url;
          const w = image.width || (naturalThumb ? source.naturalWidth : 0);
          const h = image.height || (naturalThumb ? source.naturalHeight : 0);
          const size = w && h ? fitPicture({ w, h }) : undefined;
          const overrides: NewNodeOverrides = { props: { src: image.url, ...(image.name ? { alt: image.name } : {}) }, ...(size ? { size } : {}) };
          const options: DragPreviewOptions = { source, overrides, preview: <img src={image.url} alt="" draggable={false} style={{ display: "block", width: "100%", height: "100%", objectFit: "cover" }} /> };
          drag.press(event, "Image", { label: image.name ?? t("images.addToPage"), icon: "img" }, options);
        }}
        upload={
          config?.uploadImage
            ? {
                // Blocks cannot be added on the phone screen; an upload that adds none can still run.
                disabled: onPhone && config.addUploadedImage !== false,
                busy: adding.busy,
                error: adding.error,
                onChoose: () => chooser.current?.click(),
              }
            : undefined
        }
      />
      {drag.ghost}
    </>
  );
}

/** The Themes tool: the themes of the host and the ones a person kept. */
export function ThemesTool({
  config,
  onApplyTheme,
}: Pick<StartPanelProps, "config" | "onApplyTheme">) {
  const data = useEditorState((state) => state.history.present);
  const keepTheme = config?.onThemeSave;
  return (
    <ThemesPanel
      current={data.theme}
      themes={usableThemes(config?.themes)}
      onApply={onApplyTheme}
      onSave={
        keepTheme &&
        ((name) => {
          const { id: _id, ...theme } = savedFrom(data.theme, "", name);
          return keepTheme(theme);
        })
      }
      onRename={config?.onThemeRename}
      onDelete={config?.onThemeDelete}
    />
  );
}

/** The Blocks tool: the cards to press or drag onto the page. */
export function BlocksTool({
  registry,
  onAddBlock,
  onDragMove,
  onDrop,
  dropSurface,
}: Pick<StartPanelProps, "registry" | "onAddBlock" | "onDragMove" | "onDrop" | "dropSurface">) {
  const onPhone = useEditorState((state) => state.frame === "phone");
  return (
    <BlocksPanel
      registry={registry}
      disabled={onPhone}
      onAdd={(type, overrides) => onAddBlock(type, overrides)}
      onDragMove={onDragMove}
      onDrop={onDrop}
      dropSurface={dropSurface}
    />
  );
}

/** The panel of a tool of the host. */
function HostToolContent({
  tool,
  onDragMove,
  onDrop,
  dropSurface,
}: { tool: HostTool } & Pick<StartPanelProps, "onDragMove" | "onDrop" | "dropSurface">) {
  const editor = useEditor();
  const onPhone = useEditorState((state) => state.frame === "phone");
  const root = useEditorState((state) => state.history.present.root);
  const permissions = usePermissions();
  const drag = useBlockDrag(
    { onDragMove, onDrop },
    (kind) => !onPhone && mayAdd(permissions, root, kind),
    dropSurface,
  );
  const Panel = tool.panel;
  return (
    <>
      <Panel
        editor={editor}
        label={tool.label}
        drag={{
          press: (event, kind, label, options) => drag.press(event, kind, { label, icon: "box" }, options),
          wasDragged: drag.wasDragged,
        }}
      />
      {drag.ghost}
    </>
  );
}

/** What the panel of a tool is called: the editor's words for its own, the host's for the rest. */
function labelOf(
  tool: Tool,
  hostTools: readonly HostTool[],
  t: (key: (typeof LABELS)[keyof typeof LABELS]) => string,
) {
  const host = hostTools.find(({ id }) => id === tool);
  if (host) return host.label;
  return t(LABELS[tool as keyof typeof LABELS] ?? "rail.blocks");
}

const LABELS = {
  images: "rail.images",
  themes: "rail.themes",
  layers: "rail.layers",
  blocks: "rail.blocks",
} as const;

/** The tool's own panel, whichever tool the rail chose. */
function ToolContent({ tool, ...props }: StartPanelProps & { tool: Tool }) {
  const host = usableTools(props.config?.tools).find(({ id }) => id === tool);
  if (host) {
    return <HostToolContent tool={host} onDragMove={props.onDragMove} onDrop={props.onDrop} dropSurface={props.dropSurface} />;
  }
  if (tool === "layers")
    return <LayersTool registry={props.registry} onMoveLayer={props.onMoveLayer} onUngroupLayer={props.onUngroupLayer} onRenameLayer={props.onRenameLayer} />;
  if (tool === "images") return <ImagesTool config={props.config} onAddBlock={props.onAddBlock} onDragMove={props.onDragMove} onDrop={props.onDrop} dropSurface={props.dropSurface} />;
  if (tool === "themes") {
    return <ThemesTool config={props.config} onApplyTheme={props.onApplyTheme} />;
  }
  return (
    <BlocksTool
      registry={props.registry}
      onAddBlock={props.onAddBlock}
      onDragMove={props.onDragMove}
      onDrop={props.onDrop}
      dropSurface={props.dropSurface}
    />
  );
}

/** The panel on the left: the blocks, the layers, the pictures or the themes, as the rail chose. */
export function StartPanel(props: StartPanelProps) {
  const t = useT();
  const hostTools = usableTools(props.config?.tools);
  const tool = useVisibleTool(
    useEditorState((state) => state.tool),
    hostTools.map(({ id }) => id),
  );
  return (
    <OverrideSlot name="panelStart" props={{ tool }}>
      <aside className={`${styles.panel} ${styles.start}`} aria-label={labelOf(tool, hostTools, t)}>
        <ToolContent tool={tool} {...props} />
      </aside>
    </OverrideSlot>
  );
}

/**
 * One tool's panel placed on its own, whatever tool the rail chose and whether the panel is open. A tool
 * the host hid is not drawn.
 */
export function ToolPanel({ tool, ...props }: StartPanelProps & { tool: Tool }) {
  const t = useT();
  const hostTools = usableTools(props.config?.tools);
  const isHost = hostTools.some(({ id }) => id === tool);
  const hidden = useHidden(`tool.${tool}` as HideName);
  if (hidden && !isHost) return null;
  return (
    <OverrideSlot name="panelStart" props={{ tool }}>
      <aside className={styles.panel} aria-label={labelOf(tool, hostTools, t)}>
        <ToolContent tool={tool} {...props} />
      </aside>
    </OverrideSlot>
  );
}
