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

// What is typed in a panel field and not yet stored stays, whatever arrives from outside meanwhile.
// With nothing typed, the field follows the page.

/** Gives the editor its own page with `change` made to it, as an outside change. */
const outside = (page: Page, change: { id?: string; key: string; value: unknown; where: string }) =>
  page.evaluate(({ id, key, value, where }) => {
    const held = window as unknown as Held;
    const now = structuredClone(held.__editor.flush()) as unknown as {
      root: { children: (Record<string, Record<string, unknown>> & { id: string })[] };
      meta?: Record<string, unknown>;
    };
    if (where === "meta") now.meta = { ...now.meta, [key]: value };
    else {
      const block = now.root.children.find((child) => child.id === id) as Record<string, never>;
      if (where === "styles") (block.styles as Record<string, unknown>)[key] = value;
      else (block.props as Record<string, unknown>)[key] = value;
    }
    return held.__editor.applyExternal(now);
  }, change);

const stored = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as Held).__editor.flush() as unknown as {
        root: {
          children: {
            id: string;
            props: Record<string, unknown>;
            styles: Record<string, unknown>;
          }[];
        };
        meta?: Record<string, unknown>;
      },
  );

const mine = async (page: Page) =>
  (await stored(page)).root.children.find((block) => block.id === "n1");

const told = (page: Page) =>
  page.evaluate(() => (window as unknown as Held).__actions?.length ?? 0);

const withText = async (page: Page) => {
  await open(page);
  await page.getByRole("button", { name: "Outside add Text", exact: true }).click();
  const field = page.getByRole("textbox", { name: "Text", exact: true });
  await expect(field).toBeVisible();
  return field;
};

test("keeps the words being typed in a panel field, and the field, through an outside change", async ({
  page,
}) => {
  const field = await withText(page);
  await field.fill("Mine");
  expect(await outside(page, { id: "n1", key: "text", value: "Theirs", where: "props" })).toBe(
    true,
  );
  await expect(surface(page).getByText("Theirs")).toBeVisible();
  await expect(field).toHaveValue("Mine");
  await expect(field).toBeFocused();
  await field.blur();
  expect((await mine(page))?.props.text).toBe("Mine");
});

test("lets a focused field with nothing typed follow the outside change, and stores nothing on leaving", async ({
  page,
}) => {
  const field = await withText(page);
  await field.focus();
  await outside(page, { id: "n1", key: "text", value: "Theirs", where: "props" });
  await expect(field).toHaveValue("Theirs");
  await expect(field).toBeFocused();
  const before = await told(page);
  await field.blur();
  expect(await told(page)).toBe(before);
  expect((await mine(page))?.props.text).toBe("Theirs");
});

test("stores nothing over an outside change when what was typed was taken back", async ({
  page,
}) => {
  const field = await withText(page);
  const first = await field.inputValue();
  await field.fill("x");
  await field.fill(first);
  await outside(page, { id: "n1", key: "text", value: "Theirs", where: "props" });
  await field.blur();
  expect((await mine(page))?.props.text).toBe("Theirs");
  await expect(field).toHaveValue("Theirs");
});

test("shows the outside words in a field nobody is typing in, and in one that was left", async ({
  page,
}) => {
  const field = await withText(page);
  await field.fill("Mine");
  await field.blur();
  await outside(page, { id: "n1", key: "text", value: "Theirs", where: "props" });
  await expect(field).toHaveValue("Theirs");
});

test("keeps a number being typed through an outside change of it", async ({ page }) => {
  await withText(page);
  const field = page.getByRole("textbox", { name: "Radius", exact: true });
  await field.fill("77");
  await outside(page, { id: "n1", key: "borderRadius", value: 12, where: "styles" });
  await expect(field).toHaveValue("77");
  await expect(field).toBeFocused();
  await field.blur();
  expect((await mine(page))?.styles.borderRadius).toBe(77);
});

test("keeps a page title being typed through an outside change of it", async ({ page }) => {
  await open(page);
  const field = page.getByRole("textbox", { name: "Title", exact: true });
  await field.fill("My title");
  await outside(page, { key: "title", value: "Their title", where: "meta" });
  await expect(field).toHaveValue("My title");
  await field.blur();
  expect((await stored(page)).meta?.title).toBe("My title");
});
