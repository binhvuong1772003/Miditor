import { expect, type Page, test } from "@playwright/test";
import { addTwoTexts, openEditor, openTool, pressBlock, storedPage, surface } from "./helpers";

// A group can be taken apart and named from its row in the Layers tool.
const groups = (page: Page) => surface(page).locator('[data-miditor-type="Group"]');
const layers = (page: Page) => page.getByRole("list", { name: "Layers" });

test.beforeEach(async ({ page }) => {
  await openEditor(page);
  await addTwoTexts(page);
  await pressBlock(page, "n1");
  await pressBlock(page, "n2", true);
  await page.keyboard.press("ControlOrMeta+g");
  await expect(groups(page)).toHaveCount(1);
  await openTool(page, "Layers");
});

test("the selected group row has a button that takes the group apart", async ({ page }) => {
  await layers(page).getByRole("button", { name: "Ungroup" }).click();
  await expect(groups(page)).toHaveCount(0);
  await expect(surface(page).locator('[data-miditor-id="n1"]')).toHaveCount(1);
});

test("a double click on a row names the group, and Undo takes the name back", async ({ page }) => {
  await layers(page).getByRole("button", { name: "Group", exact: true }).dblclick();
  const input = layers(page).getByRole("textbox");
  await input.fill("Corner flowers");
  await input.press("Enter");
  await expect(
    layers(page).getByRole("button", { name: "Corner flowers", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(layers(page).getByRole("button", { name: "Group", exact: true })).toBeVisible();
});

test("Escape leaves the name as it was, and keys typed in it do not touch the block", async ({
  page,
}) => {
  await layers(page).getByRole("button", { name: "Group", exact: true }).dblclick();
  const input = layers(page).getByRole("textbox");
  await input.fill("ab");
  await input.press("Backspace");
  await input.press("Escape");
  await expect(layers(page).getByRole("textbox")).toHaveCount(0);
  await expect(layers(page).getByRole("button", { name: "Group", exact: true })).toBeVisible();
  await expect(groups(page)).toHaveCount(1);
});

test("a viewer gets no button to take a group apart and cannot rename it", async ({ page }) => {
  await storedPage(page, (stored) => JSON.stringify(stored.root).includes('"Group"'));
  await page.goto(`/?readonly${process.env.E2E_INLINE ? "&inline" : ""}`);
  await openTool(page, "Layers");
  const row = layers(page).getByRole("button", { name: "Group", exact: true });
  await row.click();
  await expect(layers(page).getByRole("button", { name: "Ungroup" })).toHaveCount(0);
  await row.dblclick();
  await expect(layers(page).getByRole("textbox")).toHaveCount(0);
});
