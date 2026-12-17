import { expect, type Page, test } from "@playwright/test";
import { addFromBlocks, boxOf, openEditor, storedPage, surface } from "./helpers";

// Without `nestOnDrop`, what is dragged or pasted over a box stays out of it.
const REST = 400;
const inSample = (page: Page) =>
  surface(page).locator('[data-miditor-id="sample"] [data-miditor-type="Text"]');
const texts = (page: Page) => surface(page).locator('[data-miditor-type="Text"]');

async function restOver(page: Page, from: { x: number; y: number }, id: string): Promise<void> {
  const target = await boxOf(page, id);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 14 });
  await page.waitForTimeout(REST);
}

const middle = (b: { x: number; y: number; width: number; height: number }) => ({
  x: b.x + b.width / 2,
  y: b.y + b.height / 2,
});

test("a block rested over a box stays on the page, and nothing says it would go in", async ({
  page,
}) => {
  await openEditor(page);
  await addFromBlocks(page, "Text");
  await restOver(page, middle(await boxOf(page, "n1")), "sample");
  await expect(page.getByText("Into Box")).toHaveCount(0);
  await page.mouse.up();
  await expect(
    surface(page).locator('[data-miditor-id="sample"] [data-miditor-id="n1"]'),
  ).toHaveCount(0);
});

test("a library card rested over a box is added to the page", async ({ page }) => {
  await openEditor(page);
  const tile = await page.getByRole("button", { name: "Text", exact: true }).first().boundingBox();
  if (!tile) throw new Error("no tile");
  const before = await texts(page).count();
  await restOver(page, middle(tile), "sample");
  await page.mouse.up();
  await expect(texts(page)).toHaveCount(before + 1);
  await expect(inSample(page)).toHaveCount(0);
});

test("a paste with the pointer over a box goes on the page", async ({ page }) => {
  await openEditor(page);
  await addFromBlocks(page, "Text");
  await page.keyboard.press("ControlOrMeta+c");
  const over = middle(await boxOf(page, "sample"));
  await page.mouse.move(over.x, over.y);
  const before = await texts(page).count();
  await page.keyboard.press("ControlOrMeta+v");
  await expect(texts(page)).toHaveCount(before + 1);
  await expect(inSample(page)).toHaveCount(0);
});

test("a block already in a box stays in it while moved inside, and leaves for the page", async ({
  page,
}) => {
  // Put it in with nesting on, then reopen the stored page with nesting off.
  await openEditor(page, "&nest");
  await addFromBlocks(page, "Text");
  await restOver(page, middle(await boxOf(page, "n1")), "sample");
  await page.mouse.up();
  const inside = surface(page).locator('[data-miditor-id="sample"] [data-miditor-id="n1"]');
  await expect(inside).toHaveCount(1);
  // The page is stored a moment after the change.
  await storedPage(page, (stored) =>
    /"id":"n1"/.test(JSON.stringify(stored.root.children.find((child) => child.id === "sample"))),
  );
  await page.goto(`/?${process.env.E2E_INLINE ? "inline" : ""}`);
  await expect(inside).toHaveCount(1);

  // The first press on a block in a box takes the box; a double click goes in to the block.
  const n1 = middle(await boxOf(page, "n1"));
  await page.mouse.dblclick(n1.x, n1.y);

  // A small move, still over the box.
  const start = middle(await boxOf(page, "n1"));
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 10, start.y + 8, { steps: 6 });
  await page.mouse.up();
  await expect(inside).toHaveCount(1);

  // Far below the box: out, onto the page.
  const box = await boxOf(page, "sample");
  const from = middle(await boxOf(page, "n1"));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x, box.y + box.height + 120, { steps: 14 });
  await page.mouse.up();
  await expect(inside).toHaveCount(0);
  await expect(surface(page).locator('[data-miditor-id="n1"]')).toHaveCount(1);
});
