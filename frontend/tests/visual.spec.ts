import { expect, test } from "@playwright/test";
import { IDS, openList, signIn } from "./helpers";

/** Visual baselines per route × state × viewport (visual-regression skill). */
const cases: [name: string, persona: string, path: string, act?: (p: import("@playwright/test").Page) => Promise<void>][] = [
  ["discover", "Mei", "/discover", openList],
  ["discover-ai", "Mei", "/discover", async (p) => {
    await openList(p);
    await p.getByRole("button", { name: /Suggest people/ }).click();
    await p.clock.runFor(3000);
    await expect(p.getByText("Suggested by AI · you decide who to contact")).toBeVisible();
  }],
  ["discover-unavailable", "Mei", "/discover?mock_ai=ai_unavailable", async (p) => {
    await openList(p);
    await p.getByRole("button", { name: /Suggest people/ }).click();
    await expect(p.locator("#suggest-reason")).toBeVisible();
  }],
  // Discover, one at a time (ux.md §12).
  ["discover-one", "Mei", "/discover"],
  ["discover-one-everyone", "Mei", "/discover", async (p) => {
    await p.getByRole("button", { name: /Suggest people/ }).click();
    await p.clock.runFor(3000);
    await expect(p.getByText("Suggested by AI · you decide who to contact")).toBeVisible();
    await p.getByRole("button", { name: /^See everyone/ }).click();
    await p.mouse.move(0, 0);
    // The rail is sticky: in a full-page capture it is drawn where the page was scrolled, which differs by machine.
    await p.evaluate(() => window.scrollTo(0, 0));
  }],
  ["onboarding-4", "Tom", "/onboarding/4"],
  ["connections", "Mei", "/connections"],
  ["circles", "Mei", "/circles"],
  ["event-after", "Mei", `/events/${IDS.coffee}`],
  ["host-attendance", "Olivia", `/host/events/${IDS.coffee}`, async (p) => { await p.getByRole("tab", { name: "Attendance" }).click(); }],
  ["admin-queue", "Ada (Admin)", "/admin"],
  // Admin create-circle flow (ux.md §2, 2026-11-21).
  ["circle-new", "Ada (Admin)", "/circles/new"],
  ["circle-new-picker", "Ada (Admin)", "/circles/new", async (p) => {
    await p.getByRole("button", { name: "Choose a facilitator" }).click();
    await expect(p.getByRole("dialog", { name: "Choose a facilitator" }).getByRole("listitem").first()).toContainText("(you)");
    await p.mouse.move(0, 0);
  }],
];

for (const [name, persona, path, act] of cases) {
  test(`visual: ${name}`, async ({ page }) => {
    await signIn(page, persona, path);
    await page.waitForLoadState("networkidle");
    await page.clock.runFor(1500);
    if (act) await act(page);
    await expect(page.locator("main")).toBeVisible();
    // A modal sheet is captured at viewport size: its backdrop covers only the viewport.
    await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: !name.endsWith("-picker") });
  });
}

// ux.md §14: the landing page, signed out, with motion off so the wall holds still.
test("visual: landing", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?mock_reset=1");
  await page.getByRole("heading", { level: 1 }).waitFor();
  await page.waitForLoadState("networkidle");
  await expect(page).toHaveScreenshot("landing.png", { fullPage: true });
});
