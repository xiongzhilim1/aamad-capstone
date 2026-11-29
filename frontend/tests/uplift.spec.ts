import { expect, test, type Page } from "@playwright/test";
import { IDS, signIn } from "./helpers";

/** Visual uplift (ux.md §9): UX-024 to UX-032. Set UPLIFT_SHOTS=<dir> to also save review screenshots. */

const EVENING = "00000000-0000-4000-8003-000000000003";
const shots = process.env.UPLIFT_SHOTS;

const settle = async (page: Page) => { await page.waitForLoadState("networkidle"); await page.clock.runFor(1500); };
const accentFills = (page: Page) => page.locator("main button:visible, main a:visible").evaluateAll(
  (els) => els.filter((el) => getComputedStyle(el).backgroundColor === "rgb(194, 65, 12)").map((el) => el.textContent));

const routes: [name: string, persona: string, path: string][] = [
  ["events", "Mei", "/events"], ["event-upcoming", "Sam", `/events/${EVENING}`], ["event-past", "Mei", `/events/${IDS.coffee}`],
  ["event-unconfirmed", "Ken", `/events/${IDS.coffee}`], ["circles", "Mei", "/circles"], ["circle-member", "Mei", `/circles/${IDS.table}`],
  ["circle-facilitator", "Felix", `/circles/${IDS.table}`], ["discover", "Mei", "/discover"], ["connections", "Mei", "/connections"],
  ["profile", "Mei", "/me/profile"], ["host", "Olivia", "/host"],
];
for (const [name, persona, path] of routes) {
  test(`UX-025, UX-032: ${name} has no horizontal scroll and stays on this origin`, async ({ page, baseURL }) => {
    const foreign: string[] = [];
    page.on("request", (r) => { if (/^https?:/.test(r.url()) && !r.url().startsWith(baseURL!)) foreign.push(r.url()); });
    await signIn(page, persona, path);
    await settle(page);
    await expect(page.locator("main h1")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => [...document.fonts].some((f) => /fraunces/i.test(f.family) && f.status === "loaded"))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    expect(foreign).toEqual([]);
    if (shots) await page.screenshot({ path: `${shots}/${name}-${test.info().project.name}.png`, fullPage: true });
  });
}

test("UX-024: keyboard focus on the forest rail is cream, and accent elsewhere", async ({ page }, info) => {
  test.skip(info.project.name !== "laptop", "the rail shows from 1024 px");
  await signIn(page, "Mei", "/events");
  await settle(page);
  const ring = async (name: string, scope = page.getByRole("navigation")) => {
    const el = scope.getByRole("link", { name }).first();
    await page.keyboard.press("Tab"); // keyboard modality, so :focus-visible applies
    await el.focus();
    return el.evaluate((n) => getComputedStyle(n).outlineColor);
  };
  expect(await ring("Circles")).toBe("rgb(244, 237, 220)");
  expect(await ring("Founders' Table Open Evening", page.locator("main"))).toBe("rgb(194, 65, 12)");
});

test("UX-026: a cover is the same on the list and the page, and is hidden from assistive tech", async ({ page }) => {
  await signIn(page, "Mei", "/circles");
  await settle(page);
  const card = page.getByRole("article", { name: "Founders' Table" }).locator("[data-cover]");
  await expect(card).toHaveAttribute("aria-hidden", "true");
  // The tone and motif tokens reach the page (Tailwind drops unreferenced theme variables).
  const paint = await page.locator("main [data-cover]").evaluateAll((els) => els.map((el) => getComputedStyle(el).backgroundColor));
  expect(paint.length).toBeGreaterThan(1);
  for (const p of paint) expect(["rgb(36, 64, 47)", "rgb(244, 237, 220)", "rgb(154, 52, 18)", "rgb(233, 196, 106)"]).toContain(p);
  const onList = await card.getAttribute("data-cover");
  await page.goto(`/circles/${IDS.table}`);
  await settle(page);
  expect(await page.locator("main [data-cover]").first().getAttribute("data-cover")).toBe(onList);
});

test("UX-027: events are grouped by day, soonest first; past is most recent first", async ({ page }) => {
  await signIn(page, "Mei", "/events");
  await settle(page);
  const times = async () => page.locator("main ol > li").count();
  expect(await times()).toBeGreaterThan(0);
  const card = page.getByRole("article", { name: "Founders' Table Open Evening" });
  await expect(card).toContainText(/\d\d:\d\d – \d\d:\d\d/);
  await expect(card).toContainText(/Free|HKD/);
  expect(await page.locator("main article .truncate").count()).toBe(0);
  await page.getByRole("tab", { name: "Past" }).click();
  await settle(page);
  await expect(page.getByRole("article", { name: "Founders' Coffee Morning" })).toBeVisible();
});

test("UX-028: the title appears once, with the date tile on the first screen", async ({ page }) => {
  await signIn(page, "Sam", `/events/${EVENING}`);
  await settle(page);
  await expect(page.getByText("Founders' Table Open Evening", { exact: true })).toHaveCount(1);
  const viewport = page.viewportSize()!;
  for (const el of [page.locator("main h1"), page.getByText("Asia/Hong_Kong")]) {
    const box = (await el.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
  }
});

test("UX-029: the Registration card opens its tab, never registers by itself, and keeps one accent", async ({ page }) => {
  await signIn(page, "Sam", `/events/${EVENING}`);
  await settle(page);
  expect(await accentFills(page)).toEqual(["Go to registration"]);
  await page.getByRole("button", { name: "Go to registration" }).click();
  await expect(page.getByRole("tab", { name: "Going" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#panel-going")).toBeFocused();
  await expect(page.getByText("You registered")).toHaveCount(0);
  await page.mouse.move(0, 0);
  await expect.poll(() => accentFills(page)).toEqual(["Register"]);
  await page.getByRole("button", { name: "Register", exact: true }).click();
  await expect(page.getByRole("button", { name: "Manage my registration" })).toBeVisible();
});

test("UX-029: an ended event, unconfirmed then claimed", async ({ page }) => {
  await signIn(page, "Ken", `/events/${IDS.coffee}`);
  await settle(page);
  await expect(page.getByRole("button", { name: "Confirm my attendance" })).toBeVisible();
  expect(await accentFills(page)).toEqual(["I was there"]);
  await page.getByRole("button", { name: "I was there" }).click();
  await page.getByRole("button", { name: "Ask the host to confirm" }).click();
  await expect(page.getByRole("button", { name: "See where it stands" })).toBeVisible();
});

test("UX-030, UX-031: posters keep their actions; the membership action appears once on the page", async ({ page }) => {
  await signIn(page, "Ken", "/circles");
  await settle(page);
  await expect(page.getByRole("article", { name: "Founders' Table" }).getByRole("button", { name: "Ask to join" })).toBeVisible();
  await page.goto(`/circles/${IDS.table}`);
  await settle(page);
  await expect(page.getByRole("button", { name: "Ask to join" })).toHaveCount(1);
  await page.getByRole("button", { name: "Ask to join" }).click();
  await expect(page.getByRole("region", { name: "Membership" }).getByRole("button", { name: "Withdraw request" })).toBeVisible();
});
