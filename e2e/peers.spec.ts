import { expect, type Page, test } from "@playwright/test";
import { boxOf, gotoFrame, openWords, surface, wordsOf } from "./helpers";

// Other people on the same page: their selection is drawn, and their edits do not disturb typing here.

type Block = { id: string; props: Record<string, unknown> };
type PageShape = { root: { children: Block[] } };
type Held = {
  __editor: { flush(): PageShape; applyExternal(page: unknown): boolean };
  __setPeers(peers: unknown[]): void;
};

const open = async (page: Page) => {
  await gotoFrame(page, "/?reset&control&outside&plain&peers");
  await page.getByRole("button", { name: "Outside add Text", exact: true }).click();
  await expect(wordsOf(page, "n1")).toBeVisible();
};

/** Someone else changes the words of `n1`, or adds, copies or removes blocks. */
const outside = (page: Page, change: { words?: string; copyAs?: string; remove?: boolean }) =>
  page.evaluate((change) => {
    const editor = (window as unknown as Held).__editor;
    const before = editor.flush();
    let children = before.root.children.map((block) =>
      block.id === "n1" && change.words !== undefined
        ? { ...block, props: { ...block.props, text: change.words } }
        : block,
    );
    const first = children.find((block) => block.id === "n1") as Block;
    if (change.copyAs) children = [...children, { ...first, id: change.copyAs }];
    if (change.remove) children = children.filter((block) => block.id !== "n1");
    editor.applyExternal({ ...before, root: { ...before.root, children } });
  }, change);

const setPeers = (page: Page, peers: unknown[]) =>
  page.evaluate((peers) => (window as unknown as Held).__setPeers(peers), peers);

const field = (page: Page) => page.getByRole("textbox", { name: "Edit the text of the block" });
const outlines = (page: Page) => page.locator("[data-miditor-peer]");
const lan = { id: "p1", name: "Lan", color: "rgb(200, 30, 90)", selected: ["n1"] };

test("a change from outside leaves the words being typed and the caret", async ({ page }) => {
  await open(page);
  await openWords(page, "n1");
  await page.keyboard.type("Hello world");
  for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowLeft");
  await outside(page, { words: "Theirs" });
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveText("Hello world");
  await page.keyboard.type("big ");
  await expect(field(page)).toHaveText("Hello big world");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(wordsOf(page, "n1")).toHaveText("Hello big world");
});

test("ending an edit that typed nothing keeps what came from outside", async ({ page }) => {
  await open(page);
  await openWords(page, "n1");
  await outside(page, { words: "Theirs" });
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(field(page)).toHaveCount(0);
  await expect(wordsOf(page, "n1")).toHaveText("Theirs");
});

test("the block being typed on can be removed from outside", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await open(page);
  await openWords(page, "n1");
  await page.keyboard.type("Gone");
  await outside(page, { remove: true });
  await expect(field(page)).toHaveCount(0);
  await expect(surface(page).locator('[data-miditor-id="n1"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("opening another block does not keep the words of the first", async ({ page }) => {
  await open(page);
  await outside(page, { copyAs: "other" });
  // The copy lies over `n1`, so it is moved up to be pressed on its own.
  await page.evaluate(() => {
    const editor = (window as unknown as Held).__editor;
    const before = editor.flush() as unknown as {
      root: { children: { id: string; position: { y: { offset: number } } }[] };
    };
    const children = before.root.children.map((block) =>
      block.id === "other"
        ? {
            ...block,
            position: {
              ...block.position,
              y: { ...block.position.y, offset: block.position.y.offset - 150 },
            },
          }
        : block,
    );
    editor.applyExternal({ ...before, root: { ...before.root, children } });
  });
  await openWords(page, "n1");
  await page.keyboard.type("First");
  await openWords(page, "other");
  await expect(field(page)).toHaveText("Your text");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(wordsOf(page, "n1")).toHaveText("First");
  await expect(wordsOf(page, "other")).toHaveText("Your text");
});

test("a block someone else has selected is outlined with their name", async ({ page }) => {
  await open(page);
  await expect(outlines(page)).toHaveCount(0);
  await setPeers(page, [lan]);
  await expect(outlines(page)).toHaveCount(1);
  await expect(page.getByText("Lan", { exact: true })).toBeVisible();
  const block = await boxOf(page, "n1");
  const outline = await outlines(page).boundingBox();
  expect(outline?.x).toBeCloseTo(block.x, 0);
  expect(outline?.y).toBeCloseTo(block.y, 0);
  expect(outline?.width).toBeCloseTo(block.width, 0);
  expect(outline?.height).toBeCloseTo(block.height, 0);
  await expect(outlines(page)).toHaveCSS("outline-color", lan.color);
});

test("the outline follows the block, and goes when the block or the person does", async ({
  page,
}) => {
  await open(page);
  await setPeers(page, [{ ...lan, selected: ["n1", "later"] }]);
  await expect(outlines(page)).toHaveCount(1);
  await outside(page, { copyAs: "later" });
  await expect(outlines(page)).toHaveCount(2);
  // One tag for each person, not one for each block.
  await expect(page.getByText("Lan", { exact: true })).toHaveCount(1);
  await outside(page, { remove: true });
  await expect(outlines(page)).toHaveCount(1);
  await setPeers(page, []);
  await expect(outlines(page)).toHaveCount(0);
  await expect(page.getByText("Lan", { exact: true })).toHaveCount(0);
});

test("an unknown block and the page itself draw nothing", async ({ page }) => {
  await open(page);
  const root = await page.evaluate(
    () => ((window as unknown as Held).__editor.flush().root as unknown as { id: string }).id,
  );
  await setPeers(page, [{ ...lan, selected: ["nowhere", root] }]);
  await setPeers(page, [{ ...lan, selected: ["nowhere", root] }]);
  await expect(outlines(page)).toHaveCount(0);
});

test("an outline never takes a press", async ({ page }) => {
  await open(page);
  await setPeers(page, [lan]);
  await expect(outlines(page)).toHaveCSS("pointer-events", "none");
  await openWords(page, "n1");
});

test("words that end with a line break are not stored over a change from outside", async ({
  page,
}) => {
  await open(page);
  await outside(page, { words: "Line\n" });
  await openWords(page, "n1");
  await outside(page, { words: "Theirs" });
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(wordsOf(page, "n1")).toHaveText("Theirs");
});

test("the outline stays on the block when the canvas is zoomed and scrolled", async ({ page }) => {
  await open(page);
  await setPeers(page, [lan]);
  for (let i = 0; i < 2; i++) await page.getByRole("button", { name: "Zoom in" }).click();
  const matches = () =>
    expect(async () => {
      const block = await boxOf(page, "n1");
      const outline = await outlines(page).boundingBox();
      expect(outline?.x).toBeCloseTo(block.x, 0);
      expect(outline?.y).toBeCloseTo(block.y, 0);
      expect(outline?.width).toBeCloseTo(block.width, 0);
    }).toPass({ timeout: 3000 });
  // The zoom settles first, so what follows is the scroll alone.
  await matches();
  await page.waitForTimeout(500);
  const canvas = page.locator("section[aria-label='Canvas']");
  await canvas.evaluate((element) => element.scrollBy(60, 90));
  expect(await canvas.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  await matches();
});
