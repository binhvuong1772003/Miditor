import { expect, type Page, test } from "@playwright/test";
import { gotoFrame, surface } from "./helpers";

// A page changed outside the editor, given to a mounted editor with `controller.applyExternal`.

type Block = { id: string; props: Record<string, unknown> };
type Controller = {
  flush(): { root: { children: Block[] } };
  applyExternal(page: unknown): boolean;
  getHistory(): { past: unknown[]; future: unknown[] };
};
type Held = { __editor: Controller; __actions?: unknown[] };

const open = async (page: Page) => {
  await gotoFrame(page, "/?reset&control&outside&plain");
  await expect(page.getByRole("button", { name: "Outside add Text", exact: true })).toBeVisible();
};

test("shows the page without a step or a word to the host, and keeps the selection", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("button", { name: "Outside add Text", exact: true }).click();
  await expect(page.getByTestId("outside-selection")).toHaveText("n1");
  const result = await page.evaluate(() => {
    const held = window as unknown as Held;
    const before = held.__editor.flush();
    const mine = before.root.children.find((block) => block.id === "n1") as Block;
    const theirs = { ...mine, id: "theirs", props: { ...mine.props, text: "From outside" } };
    const told = held.__actions?.length ?? 0;
    const ok = held.__editor.applyExternal({
      ...before,
      root: { ...before.root, children: [...before.root.children, theirs] },
    });
    return { ok, told, steps: held.__editor.getHistory() };
  });
  expect(result.ok).toBe(true);
  expect(result.steps).toMatchObject({ past: [], future: [] });
  await expect(surface(page).getByText("From outside")).toBeVisible();
  await expect(page.getByTestId("outside-selection")).toHaveText("n1");
  await expect(page.getByRole("button", { name: "Outside undo", exact: true })).toBeDisabled();
  expect(await page.evaluate(() => (window as unknown as Held).__actions?.length ?? 0)).toBe(
    result.told,
  );
});
