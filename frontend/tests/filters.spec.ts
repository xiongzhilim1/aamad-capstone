import { expect, test, type Page } from "@playwright/test";
import { openList, signIn } from "./helpers";

/** ux.md §13: Discover's filters in one compact row (UX-064 to UX-068). */

const project = () => test.info().project.name;
const isPhone = () => project() === "phone";
const settle = async (page: Page) => { await page.waitForLoadState("networkidle"); await page.clock.runFor(1500); };
const bar = (page: Page) => page.getByRole("region", { name: "Filters" });
const cards = (page: Page) => page.getByRole("article").count();
const showResults = (page: Page) => page.getByRole("dialog").getByRole("button", { name: /^Show \d+ results$/ });

async function open(page: Page, query = "") {
  await signIn(page, "Mei", `/discover${query}`);
  await settle(page);
}

test("UX-064: the filter bar is compact and the card's name is on the first screen", async ({ page }) => {
  test.skip(isPhone(), "phones have the Filters button");
  await open(page);
  const height = (await bar(page).boundingBox())!.height;
  // Two lines at 1280, three at 768, with Show in the bar (frontend.md §15).
  expect(height).toBeLessThanOrEqual(project() === "laptop" ? 120 : 160);
  const name = (await page.getByRole("article").getByRole("heading", { level: 2 }).boundingBox())!;
  expect(name.y + name.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  await expect(page.getByRole("heading", { name: "Filters", exact: true })).toHaveCount(1); // the bar's hidden heading
  // The bar wraps rather than run off the page, also with a wide font.
  await page.addStyleTag({ content: 'html { font-family: Verdana, "DejaVu Sans", sans-serif !important }' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  const sticksOut = await bar(page).evaluate((b) => {
    const edge = b.getBoundingClientRect().right;
    return [...b.querySelectorAll("button, select, label, span")].filter((e) => e.getBoundingClientRect().right > edge + 0.5).length;
  });
  expect(sticksOut, "controls past the bar's edge").toBe(0);
});

test("UX-064: on phones the sheet opens on Stage, Area, Meeting and Show; the rest is under More, closed", async ({ page }) => {
  test.skip(!isPhone(), "phones only");
  await open(page);
  await page.getByRole("button", { name: "Filters (0)" }).click();
  const sheet = page.getByRole("dialog");
  const labels = await sheet.evaluate((d) =>
    [...d.querySelectorAll("[role=group] > span, label, summary")].map((e) => e.textContent?.trim()).filter(Boolean));
  expect(labels.slice(0, 5)).toEqual(["Stage", "Area", "Meeting", "Show", "More"]);
  await expect(sheet.getByRole("group", { name: "Interests" })).toBeHidden();
});

test("UX-065: every filter is reachable and the counts are right", async ({ page }) => {
  await open(page);
  await openList(page);
  const all = await cards(page);
  if (isPhone()) await page.getByRole("button", { name: "Filters (0)" }).click();
  const scope = isPhone() ? page.getByRole("dialog") : bar(page);
  await scope.getByRole("button", { name: "Seasoned entrepreneur" }).click();
  await scope.getByLabel("Area", { exact: true }).selectOption("hong_kong_island");
  await scope.getByLabel("Meeting", { exact: true }).selectOption({ index: 1 });
  await expect(scope.getByRole("group", { name: "Show" }).getByRole("button", { name: "People" })).toHaveAttribute("aria-pressed", "true");
  if (isPhone()) {
    await page.getByRole("dialog").getByText("More", { exact: true }).click();
  } else {
    await bar(page).getByRole("button", { name: "More filters (0)" }).click();
  }
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("group", { name: "Interests" }).getByRole("button").first().click();
  await sheet.getByRole("group", { name: "Challenges" }).getByRole("button").first().click();
  await sheet.getByLabel("Faith-centred circles only").check();
  await showResults(page).click();
  if (isPhone()) {
    await expect(page.getByRole("button", { name: "Filters (6)" })).toBeVisible();
  } else {
    await expect(bar(page).getByRole("button", { name: "More filters (3)" })).toBeVisible();
  }
  if (isPhone()) {
    await page.getByRole("button", { name: "Filters (6)" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Clear all filters" }).click();
    await showResults(page).click();
  } else {
    await bar(page).getByRole("button", { name: "Clear all filters" }).click();
  }
  await settle(page);
  await expect.poll(() => cards(page)).toBe(all);
  await expect(page.getByRole("button", { name: isPhone() ? "Filters (0)" : "More filters (0)" })).toBeVisible();
});

test("UX-066: keyboard only, the sheet traps focus, closes with Escape and gives focus back", async ({ page }) => {
  await open(page);
  const opener = page.getByRole("button", { name: isPhone() ? "Filters (0)" : "More filters (0)" });
  await opener.focus();
  await page.keyboard.press("Enter");
  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();
  // A native modal dialog: the page behind is inert, so focus stays in the sheet or goes to the browser itself.
  let inside = 0;
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    const where = await sheet.evaluate((d) => d.contains(document.activeElement) ? "sheet" : document.activeElement === document.body ? "browser" : "page");
    expect(where).not.toBe("page");
    if (where === "sheet") inside++;
  }
  expect(inside).toBeGreaterThan(30);
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(opener).toBeFocused();
});

test("UX-066: from tablets up, Tab goes through the bar in the order shown", async ({ page }) => {
  test.skip(isPhone(), "phones have the Filters button");
  await open(page);
  const order = await bar(page).evaluate((b) =>
    [...b.querySelectorAll("button, select")].map((e) => e.textContent?.trim() || e.getAttribute("aria-label") || e.tagName));
  await page.getByRole("tab", { name: "One at a time" }).focus();
  const seen: string[] = [];
  for (let i = 0; i < order.length; i++) {
    await page.keyboard.press("Tab");
    seen.push(await page.evaluate(() => document.activeElement?.textContent?.trim() || document.activeElement?.tagName || ""));
  }
  expect(seen).toEqual(order);
});

test("UX-067: no sideways scroll at 320 px with a wide font, the sheet included", async ({ page }) => {
  test.skip(!isPhone(), "one narrow width");
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page);
  await page.addStyleTag({ content: 'html { font-family: Verdana, "DejaVu Sans", sans-serif !important }' });
  const over = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(await over()).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Filters (0)" }).click();
  await page.getByRole("dialog").getByText("More", { exact: true }).click();
  expect(await page.getByRole("dialog").evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0);
});

test("UX-068: filters work while suggestions are unavailable, in both views", async ({ page }) => {
  await open(page, "?mock_ai=ai_unavailable");
  await page.getByRole("button", { name: /Suggest people/ }).click();
  await expect(page.getByRole("button", { name: /Suggest people/ })).toBeDisabled();
  for (const view of ["List", "One at a time"]) {
    await page.getByRole("tab", { name: view }).click();
    if (isPhone()) await page.getByRole("button", { name: /^Filters \(/ }).click();
    const scope = isPhone() ? page.getByRole("dialog") : bar(page);
    const chip = scope.getByRole("button", { name: "Seasoned entrepreneur" });
    await chip.click();
    await expect(chip).toHaveAttribute("aria-pressed", "true");
    await chip.click();
    if (isPhone()) await showResults(page).click();
  }
  await openList(page);
  await expect(page.getByRole("article").first()).toBeVisible();
  const before = await cards(page);
  if (isPhone()) await page.getByRole("button", { name: /^Filters \(/ }).click();
  await (isPhone() ? page.getByRole("dialog") : bar(page)).getByRole("button", { name: "Seasoned entrepreneur" }).click();
  if (isPhone()) await showResults(page).click();
  await expect.poll(() => cards(page)).toBeLessThan(before);
});

test("QA-014: on phones, undoing the last choice under More keeps More open and the focus where it was", async ({ page }) => {
  test.skip(!isPhone(), "phones only");
  await open(page);
  await page.getByRole("button", { name: "Filters (0)" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByText("More", { exact: true }).click();
  const chip = sheet.getByRole("group", { name: "Interests" }).getByRole("button").first();
  await chip.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(chip).toHaveAttribute("aria-pressed", "false");
  expect(await sheet.locator("details").evaluate((d) => (d as HTMLDetailsElement).open)).toBe(true);
  await expect(chip).toBeFocused();
  // Closed and opened again with a choice on, it opens on More.
  await chip.click();
  await showResults(page).click();
  await page.getByRole("button", { name: "Filters (1)" }).click();
  expect(await sheet.locator("details").evaluate((d) => (d as HTMLDetailsElement).open)).toBe(true);
});

test("QA-015: Clear all filters by keyboard leaves focus on the first Stage chip", async ({ page }) => {
  await open(page);
  if (isPhone()) await page.getByRole("button", { name: "Filters (0)" }).click();
  const scope = isPhone() ? page.getByRole("dialog") : bar(page);
  await scope.getByRole("button", { name: "New entrepreneur" }).click();
  await scope.getByRole("button", { name: "Clear all filters" }).focus();
  await page.keyboard.press("Enter");
  await expect(scope.getByRole("button", { name: "Clear all filters" })).toHaveCount(0);
  await expect(scope.getByRole("button", { name: "Seasoned entrepreneur" })).toBeFocused();
  await expect(scope.getByRole("button", { name: "New entrepreneur" })).toHaveAttribute("aria-pressed", "false");
});
