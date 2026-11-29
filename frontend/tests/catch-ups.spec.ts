import { expect, test, type Page } from "@playwright/test";
import { IDS, signIn } from "./helpers";

/** Catch-up log (ux.md §11): UX-047 to UX-052, at 375, 768 and 1280. Set JOURNAL_SHOTS=<dir> for screenshots. */

const LILY = `/connections/${IDS.samLily}`;
const SAM = "00000000-0000-4000-8001-000000000008";
const DB = "pc.mock.db";
const shots = process.env.JOURNAL_SHOTS;
const shot = async (page: Page, name: string) => {
  if (!shots) return;
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${shots}/${name}-${test.info().project.name}.png` });
};
const area = (page: Page) => page.getByRole("region", { name: "Catch-ups" });
const logButton = (page: Page) => page.getByRole("button", { name: "Log a catch-up" });
const entries = (page: Page) => area(page).getByRole("listitem");
const when = (page: Page) => area(page).getByLabel("When did you meet?");
const open = async (page: Page, who = "Sam", path = LILY) => {
  await signIn(page, who, path);
  await expect(logButton(page)).toBeVisible();
  // The page settles once the notes are in.
  await expect(page.getByRole("heading", { name: "Your notes" })).toBeVisible();
  await expect(page.getByRole("status", { name: "Loading your notes" })).toHaveCount(0);
};
const changeDb = (page: Page, fn: string) => page.evaluate(([key, body]) => {
  const db = JSON.parse(sessionStorage.getItem(key)!);
  new Function("db", body)(db);
  sessionStorage.setItem(key, JSON.stringify(db));
}, [DB, fn]);
const log = async (page: Page, day: string, rating?: string) => {
  await logButton(page).click();
  await when(page).fill(day);
  if (rating) await area(page).getByLabel(/How useful was it/).selectOption(rating);
  await page.getByRole("button", { name: "Save catch-up" }).click();
  await expect(when(page)).toHaveCount(0);
};
const accents = (page: Page) => page.locator("main button:visible, main a:visible").evaluateAll(
  (els) => els.filter((el) => getComputedStyle(el).backgroundColor === "rgb(194, 65, 12)").map((el) => el.textContent));

test("UX-047: one button and no questions until it is pressed", async ({ page }) => {
  await open(page, "Lily");
  await expect(area(page)).toContainText("Nothing logged yet.");
  await expect(area(page)).toContainText("Only you can see your log.");
  await expect(area(page).locator("input, select, textarea")).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText(/First catch-up|Second catch-up|Did you meet/);
  await area(page).scrollIntoViewIfNeeded();
  await shot(page, "catch-ups-empty");
  await logButton(page).click();
  await expect(logButton(page)).toHaveAttribute("aria-expanded", "true");
  await expect(when(page)).toBeFocused();
  await expect(when(page)).toHaveValue("2026-11-17");
  await expect(when(page)).toHaveAttribute("max", "2026-11-17");
  await expect(area(page).locator("input, select")).toHaveCount(2);
  await shot(page, "catch-ups-form");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(logButton(page)).toBeFocused();
  await expect(area(page).locator("input, select")).toHaveCount(0);
});

test("UX-048: log more than two, edit and delete in place, with focus where it belongs", async ({ page }) => {
  await open(page);
  await expect(entries(page)).toHaveText([/^15 November · 4 of 5/]);
  await log(page, "2026-11-16");
  await expect(page.getByRole("status").filter({ hasText: "Catch-up saved." })).toBeVisible();
  await expect(logButton(page)).toBeFocused();
  await log(page, "2026-11-13", "2");
  await log(page, "2026-11-17", "5");
  await expect(entries(page)).toHaveText([/^17 November · 5 of 5/, /^16 November(?! ·)/, /^15 November · 4 of 5/, /^13 November · 2 of 5/]);
  await area(page).scrollIntoViewIfNeeded();
  await shot(page, "catch-ups-list");

  await page.getByRole("button", { name: "Edit catch-up on 16 November" }).click();
  await expect(when(page)).toBeFocused();
  await when(page).fill("2026-11-14");
  await area(page).getByLabel(/How useful was it/).selectOption("3");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(entries(page).nth(2)).toHaveText(/^14 November · 3 of 5/);
  await expect(page.getByRole("button", { name: "Edit catch-up on 14 November" })).toBeFocused();

  await page.getByRole("button", { name: "Delete catch-up on 13 November" }).click();
  const dialog = page.getByRole("dialog", { name: "Delete this catch-up?" });
  await expect(dialog.getByRole("button", { name: "Keep catch-up" })).toBeFocused();
  await dialog.getByRole("button", { name: "Delete catch-up" }).click();
  await expect(entries(page)).toHaveCount(3);
  await expect(page.getByRole("heading", { name: "Catch-ups" })).toBeFocused();
  await page.reload();
  await expect(entries(page)).toHaveCount(3);
});

test("UX-048: after a save the page offers a note once, and the link goes to the note box", async ({ page }) => {
  await open(page);
  await log(page, "2026-11-16");
  await expect(area(page)).toContainText("Want to note something down?");
  await area(page).getByRole("button", { name: "Write a note" }).click();
  await expect(page.getByLabel("What do you want to remember?")).toBeFocused();
  await expect(area(page)).not.toContainText("Want to note something down?");
});

test("UX-048: five show first, older ones five at a time; a date that was not recorded says so", async ({ page }) => {
  await open(page);
  await changeDb(page, `for (let d = 1; d <= 11; d++) db.connections[0].catch_ups.push({ id: "c" + d, author: "${SAM}", on_date: d === 11 ? null : "2026-10-" + String(d).padStart(2, "0"), rating: null });`);
  await page.reload();
  await expect(entries(page)).toHaveCount(5);
  await area(page).getByRole("button", { name: "Show older catch-ups" }).click();
  await expect(entries(page)).toHaveCount(10);
  await expect(entries(page).nth(5).locator("p")).toBeFocused();
  await area(page).getByRole("button", { name: "Show older catch-ups" }).click();
  await expect(entries(page).last()).toContainText("Date not recorded");
  await expect(page.getByRole("button", { name: "Delete catch-up with no date" })).toBeVisible();
});

test("UX-049: the same date and a future date say why, with the answers kept", async ({ page }) => {
  await open(page);
  await logButton(page).click();
  await when(page).fill("2026-11-18");
  await expect(area(page)).toContainText("Choose today or an earlier date.");
  await expect(page.getByRole("button", { name: "Save catch-up" })).toBeDisabled();
  await when(page).fill("2026-11-15");
  await area(page).getByLabel(/How useful was it/).selectOption("1");
  await page.getByRole("button", { name: "Save catch-up" }).click();
  await expect(area(page)).toContainText("You've already logged a catch-up on 15 November. Edit that one instead.");
  await expect(when(page)).toHaveValue("2026-11-15");
  await expect(area(page).getByLabel(/How useful was it/)).toHaveValue("1");
  await expect(entries(page)).toHaveCount(1);
});

const failAt = (op: string, status: string) => `${LILY}?mock_fail=1&mock_fail_status=${status}&mock_fail_on=${encodeURIComponent(op)}`;
test("UX-049: the limit, a failure and an ended connection, with the answers kept", async ({ page }) => {
  const POST = "POST /connections/{connection_id}/catch-ups";
  const cases: [string, string][] = [
    ["catch_up_limit", "You've reached 100 catch-ups with Lily. Delete one to add another."],
    ["500", "Couldn't save your catch-up. Your answers are still here."],
    ["network", "Couldn't save your catch-up. Your answers are still here."],
    ["404", "You're no longer connected with Lily, so this can't be saved."],
  ];
  // Leaving with the form filled in is meant to warn; here it is just on the way.
  page.on("dialog", (d) => d.accept().catch(() => {}));
  await signIn(page, "Sam", LILY);
  for (const [status, message] of cases) {
    await page.goto(failAt(POST, status));
    await logButton(page).click();
    await when(page).fill("2026-11-10");
    await page.getByRole("button", { name: "Save catch-up" }).click();
    await expect(area(page)).toContainText(message);
    await expect(area(page)).not.toContainText("Copy your text");
    await expect(when(page)).toHaveValue("2026-11-10");
    if (status === "500") {
      await area(page).getByRole("button", { name: "Retry" }).click();
      await expect(entries(page)).toHaveCount(2);
    }
  }
  await page.goto(failAt("DELETE /connections/{connection_id}/catch-ups/{catch_up_id}", "500"));
  await page.getByRole("button", { name: "Delete catch-up on 15 November" }).click();
  const dialog = page.getByRole("dialog", { name: "Delete this catch-up?" });
  await dialog.getByRole("button", { name: "Delete catch-up" }).click();
  await expect(dialog).toContainText("Couldn't delete your catch-up. Nothing changed.");
  await expect(dialog.getByRole("button", { name: "Retry" })).toBeFocused();
});

test("UX-050: nothing changes for the other person when one of the pair logs", async ({ page }) => {
  const html = async () => (await page.locator("main").innerHTML()).replace(/(id|for|aria-[a-z]+)="[^"]*"/g, "");
  await open(page, "Lily");
  await page.getByRole("button", { name: "Prepare for our next meet-up" }).click();
  await expect(page.locator("#prep-card")).toContainText("Put together from");
  const before = await html();
  await page.goto("/connections");
  await expect(page.getByText("Rate a catch-up to start")).toBeVisible();
  const listBefore = await html();
  await changeDb(page, `db.connections[0].catch_ups.push({ id: "s2", author: "${SAM}", on_date: "2026-11-16", rating: 1 }, { id: "s3", author: "${SAM}", on_date: "2026-11-14", rating: 5 });`);
  await page.goto(LILY);
  await page.getByRole("button", { name: "Prepare for our next meet-up" }).click();
  await expect(page.locator("#prep-card")).toContainText("Put together from");
  expect(await html()).toBe(before);
  await page.goto("/connections");
  await expect(page.getByText("Rate a catch-up to start")).toBeVisible();
  expect(await html()).toBe(listBefore);
});

test("UX-051: the list, card and panel follow, and no screen says check-in", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Prepare for our next meet-up" }).click();
  await expect(page.locator("#prep-card")).toContainText("You met on 15 November, and rated it 4 of 5.");
  await log(page, "2026-11-17", "2");
  await expect(page.locator("#prep-card")).toContainText("You met on 17 November, and rated it 2 of 5.");
  await page.getByRole("button", { name: "End this connection" }).click();
  await expect(page.locator("body")).not.toContainText(/check-in/i);
  await page.keyboard.press("Escape");
  await page.getByRole("main").getByRole("link", { name: "Connections" }).click();
  await expect(page.getByRole("article", { name: "Lily" })).toContainText("Last catch-up: 17 Nov");
  await expect(page.getByRole("region", { name: "Who you enjoy meeting" }).getByRole("definition")).toHaveText(["2", "3 of 5", "2"]);
  await page.getByRole("button", { name: "Export my journal" }).click();
  await expect(page.locator("body")).not.toContainText(/check-in/i);
});

test("UX-052: leaving with an answer changed asks; an untouched form does not", async ({ page }) => {
  await open(page);
  const back = page.getByRole("main").getByRole("link", { name: "Connections" });
  await logButton(page).click();
  await when(page).fill("2026-11-10");
  await back.click();
  const dialog = page.getByRole("dialog", { name: "Leave without saving this catch-up?" });
  await expect(dialog.getByRole("button", { name: "Keep writing" })).toBeFocused();
  await dialog.getByRole("button", { name: "Keep writing" }).click();
  await expect(when(page)).toHaveValue("2026-11-10");
  await page.getByRole("button", { name: "Cancel" }).click();
  await logButton(page).click();
  await back.click();
  await page.waitForURL(/\/connections$/);
});

test("UX-052: log, edit and delete by keyboard alone, with one accent at most", async ({ page }) => {
  await open(page);
  await logButton(page).focus();
  await page.keyboard.press("Enter");
  await expect(when(page)).toBeFocused();
  await page.getByLabel("What do you want to remember?").fill("x");
  await expect.poll(() => accents(page)).toEqual(["Save note"]);
  await page.getByLabel("What do you want to remember?").fill("");
  await when(page).focus();
  await when(page).fill("2026-11-16");
  const tabTo = async (name: string) => {
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press("Tab");
      if (await page.evaluate((n) => (document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent ?? "").trim() === n, name)) return;
    }
    throw new Error(`not reachable by Tab: ${name}`);
  };
  await tabTo("Save catch-up");
  await page.keyboard.press("Enter");
  await expect(logButton(page)).toBeFocused();
  await tabTo("Edit catch-up on 16 November");
  await page.keyboard.press("Enter");
  await expect(when(page)).toBeFocused();
  await tabTo("Cancel");
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "Edit catch-up on 16 November" })).toBeFocused();
  await tabTo("Delete catch-up on 16 November");
  await page.keyboard.press("Enter");
  await tabTo("Delete catch-up");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Catch-ups" })).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});
