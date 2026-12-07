import { expect, test, type Page } from "@playwright/test";
import { LANDING_PEOPLE } from "../app/_landing/people";
import { seedDb } from "../lib/api/mock/seed";
import { signIn } from "./helpers";

/** ux.md §14: the landing page (UX-069 to UX-075). UX-070 (no data requests) is in tests-live. */

const isPhone = () => test.info().project.name === "phone";
const STAGE = { seasoned: "Seasoned entrepreneur", new: "New entrepreneur", aspiring: "Thinking of starting" } as const;

async function open(page: Page) {
  await page.goto("/?mock_reset=1");
  await page.getByRole("heading", { level: 1 }).waitFor();
}
const preview = (page: Page) => page.getByRole("region", { name: /Like the apps you know/ });
/** True if a card starts to fly within the click: watched from inside the page, so no retry hides it. */
async function clickAndWatchFlight(page: Page, name: string) {
  await page.evaluate(() => {
    const w = window as unknown as { flew: boolean };
    w.flew = false;
    new MutationObserver(() => { if (document.querySelector(".landing-card.is-left, .landing-card.is-right")) w.flew = true; })
      .observe(document.querySelector(".landing-stack")!, { subtree: true, attributes: true, childList: true });
  });
  await preview(page).getByRole("button", { name }).click();
  await page.waitForTimeout(600);
  return page.evaluate(() => (window as unknown as { flew: boolean }).flew);
}
const topName = (page: Page) => preview(page).locator(".landing-card:not(.is-back) h3").textContent();

test("UX-069: signed out, / is the landing page with two ways in and the demo label", async ({ page }) => {
  await open(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your people are already here.");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.getByText("Demo · synthetic data.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
  const steps = page.getByRole("link", { name: /Step inside/ });
  await expect(steps).toHaveCount(2);
  for (const link of await steps.all()) await expect(link).toHaveAttribute("href", "/login");
  await steps.first().click();
  await page.waitForURL(/\/login/);
});

test("UX-069: signed in, / goes on to Discover", async ({ page }) => {
  await signIn(page, "Mei", "/");
  await page.waitForURL(/\/discover/);
});

test("UX-071: only listed seeded people, with public fields, and no future-scope copy", async ({ page }) => {
  const listed = Object.values(seedDb(Date.now()).users).filter((u) => u.listed && !u.is_admin);
  expect(LANDING_PEOPLE.map((p) => p.name).sort()).toEqual(listed.map((u) => u.display_name).sort());
  for (const p of LANDING_PEOPLE) {
    const u = listed.find((x) => x.display_name === p.name)!;
    expect(p.avatar, p.name).toBe(u.avatar);
    expect(p.stage, p.name).toBe(STAGE[u.stage as keyof typeof STAGE]);
    expect(p.summary, p.name).toBe(u.fields.summary);
  }
  await open(page);
  const text = (await page.locator("main").innerText()).toLowerCase();
  for (const word of ["fractional", "transition", "walk", "going", "members"]) expect(text, word).not.toContain(word);
  for (const u of Object.values(seedDb(Date.now()).users).filter((x) => !x.listed)) {
    await expect(page.getByText(u.display_name.replace(/ \(.*\)/, ""), { exact: true })).toHaveCount(0);
  }
});

test("UX-072: with motion on, the card flies", async ({ page }) => {
  await open(page);
  expect(await clickAndWatchFlight(page, "Ask to connect")).toBe(true);
});

test("UX-072: the preview moves on, says what the app would do, and that it sends nothing", async ({ page }) => {
  await open(page);
  const first = await topName(page);
  await preview(page).getByRole("button", { name: "Ask to connect" }).click();
  await expect(preview(page).getByRole("status")).toHaveText(`In the app, ${first} would see your request and you'd connect only if ${first} says yes. This preview sends nothing.`);
  await expect.poll(() => topName(page)).not.toBe(first);
  const second = await topName(page);
  await preview(page).getByRole("button", { name: "Not now" }).click();
  await expect(preview(page).getByRole("status")).toHaveText(`In the app, nothing is stored and ${second} is never told. This preview sends nothing.`);
  await expect.poll(() => topName(page)).not.toBe(second);
  // After the last card it starts again.
  for (let i = 2; i < LANDING_PEOPLE.length; i++) {
    const name = await topName(page);
    await preview(page).getByRole("button", { name: "Not now" }).click();
    await expect.poll(() => topName(page)).not.toBe(name);
  }
  expect(await topName(page)).toBe(first);
});

test("UX-073: Pause motion stops the wall for the visit", async ({ page }) => {
  await open(page);
  const state = () => page.locator(".landing-col").first().evaluate((el) => getComputedStyle(el).animationPlayState);
  expect(await state()).toBe("running");
  const pause = page.getByRole("button", { name: "Pause motion" });
  await pause.click();
  await expect(pause).toHaveAttribute("aria-pressed", "true");
  expect(await state()).toBe("paused");
  await page.reload();
  await expect(page.getByRole("button", { name: "Pause motion" })).toHaveAttribute("aria-pressed", "true");
  expect(await state()).toBe("paused");
  // Paused, the cards swap in place.
  expect(await clickAndWatchFlight(page, "Not now")).toBe(false);
});

test("UX-073: with reduced motion nothing drifts or flies", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  expect(await page.locator(".landing-col").first().evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
  const toggle = page.getByRole("button", { name: "Motion off" });
  await expect(toggle).toBeDisabled();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  const first = await topName(page);
  expect(await clickAndWatchFlight(page, "Ask to connect")).toBe(false);
  expect(await topName(page)).not.toBe(first);
});

test("UX-074: keyboard order, with a visible focus ring", async ({ page }) => {
  await open(page);
  const order = ["Skip to content", "Sign in", "Step inside", "Pause motion", "Not now", "Ask to connect", "Step inside"];
  const seen: string[] = [];
  for (let i = 0; i < 12 && seen.length < order.length; i++) {
    await page.keyboard.press("Tab");
    const name = await page.evaluate(() => (document.activeElement as HTMLElement | null)?.innerText.replace("→", "").trim() ?? "");
    if (name) seen.push(name);
    const ring = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
    expect(ring, name).not.toBe("none");
  }
  expect(seen).toEqual(order);
});

test("UX-075: Step inside is on the first screen on phones; nothing scrolls sideways at 320 with a wide font", async ({ page }) => {
  test.skip(!isPhone(), "phone sizes only");
  await open(page);
  await expect(page.getByRole("link", { name: /Step inside/ }).first()).toBeInViewport();
  await page.setViewportSize({ width: 320, height: 640 });
  await page.addStyleTag({ content: 'html { font-family: Verdana, "DejaVu Sans", sans-serif !important }' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
