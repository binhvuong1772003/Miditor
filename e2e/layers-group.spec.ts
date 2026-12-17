import { expect, type Page, test } from "@playwright/test";
import { addTwoTexts, openEditor, openTool, pressBlock, surface } from "./helpers";

// A group can be taken apart from its row in the Layers tool.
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
