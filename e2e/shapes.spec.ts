import { expect, test } from "@playwright/test";
import { blocks, openEditor, properties, surface } from "./helpers";

test("the Shape card asks which shape, then adds the one chosen", async ({ page }) => {
  await openEditor(page);
  const card = page.getByRole("button", { name: "Shape", exact: true });
  await card.click();

  const shapes = page.getByRole("group", { name: "Choose a shape for Shape" });
  await expect(shapes).toBeVisible();
  await expect(shapes.getByRole("button")).toHaveCount(13);
  await expect(page.getByRole("button", { name: "Back to the blocks" })).toBeVisible();

  await shapes.getByRole("button", { name: "Diamond" }).click();
  await expect(shapes).toHaveCount(0);
  // The screen is gone and the library is back.
  await expect(card).toBeVisible();

  // The block on the page is cut as the shape that was pressed.
  const layer = surface(page).locator('[data-miditor-id="n1"] [aria-hidden="true"]');
  await expect(layer).toHaveAttribute(
    "style",
    /clip-path: polygon\(50% 0(px)?, 100% 50%, 50% 100%, 0(px)? 50%\)/,
  );

  // The shape was chosen when the block was added, so the panel does not ask for it again.
  const content = properties(page).getByRole("region", { name: "Content" });
  await expect(content.getByRole("combobox", { name: "Shape" })).toHaveCount(0);
  await expect(content.getByRole("button", { name: "Fill colour" })).toBeVisible();
});

test("a shape dragged from the list lands on the page as that shape", async ({ page }) => {
  await openEditor(page);
  await page.getByRole("button", { name: "Shape", exact: true }).click();
  const shapes = page.getByRole("group", { name: "Choose a shape for Shape" });
  const diamond = await shapes.getByRole("button", { name: "Diamond" }).boundingBox();
  const sheet = await surface(page).locator('[data-miditor-id="root"]').boundingBox();
  if (!diamond || !sheet) throw new Error("the list or the page is not drawn");

  await page.mouse.move(diamond.x + diamond.width / 2, diamond.y + diamond.height / 2);
  await page.mouse.down();
  await page.mouse.move(sheet.x + sheet.width / 2, sheet.y + sheet.height / 2, { steps: 12 });
  await page.mouse.up();

  const layer = surface(page).locator('[data-miditor-id="n1"] [aria-hidden="true"]');
  await expect(layer).toHaveAttribute(
    "style",
    /clip-path: polygon\(50% 0(px)?, 100% 50%, 50% 100%, 0(px)? 50%\)/,
  );
  // The list stays open, so another shape can be dragged out of it.
  await expect(shapes).toBeVisible();
});

test("Esc closes the list of shapes without adding a block", async ({ page }) => {
  await openEditor(page);
  const before = await blocks(page).count();
  await page.getByRole("button", { name: "Shape", exact: true }).click();
  const shapes = page.getByRole("group", { name: "Choose a shape for Shape" });
  await shapes.getByRole("button", { name: "Pill" }).press("Escape");
  await expect(shapes).toHaveCount(0);
  await expect(blocks(page)).toHaveCount(before);
});

test("Esc puts focus back on the card that opened the list", async ({ page }) => {
  await openEditor(page);
  const card = page.getByRole("button", { name: "Shape", exact: true });
  await card.focus();
  await card.press("Enter");
  const shapes = page.getByRole("group", { name: "Choose a shape for Shape" });
  await shapes.getByRole("button", { name: "Hexagon" }).press("Escape");
  await expect(shapes).toHaveCount(0);
  await expect(card).toBeFocused();
});

test("choosing a shape puts focus back on the card too", async ({ page }) => {
  await openEditor(page);
  const card = page.getByRole("button", { name: "Shape", exact: true });
  await card.focus();
  await card.press("Enter");
  const shapes = page.getByRole("group", { name: "Choose a shape for Shape" });
  await shapes.getByRole("button", { name: "Pill" }).press("Enter");
  await expect(shapes).toHaveCount(0);
  await expect(card).toBeFocused();
});
