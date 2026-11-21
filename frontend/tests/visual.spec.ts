import { expect, test } from "@playwright/test";
import { IDS, signIn } from "./helpers";

/** Visual baselines per route × state × viewport (visual-regression skill). */
const cases: [name: string, persona: string, path: string, act?: (p: import("@playwright/test").Page) => Promise<void>][] = [
  ["discover", "Mei", "/discover"],
  ["discover-ai", "Mei", "/discover", async (p) => {
    await p.getByRole("button", { name: /Suggest people/ }).click();
    await p.clock.runFor(3000);
    await expect(p.getByText("Suggested by AI · you decide who to contact")).toBeVisible();
  }],
  ["discover-unavailable", "Mei", "/discover?mock_ai=ai_unavailable", async (p) => {
    await p.getByRole("button", { name: /Suggest people/ }).click();
    await expect(p.locator("#suggest-reason")).toBeVisible();
  }],
  ["onboarding-4", "Tom", "/onboarding/4"],
  ["connections", "Mei", "/connections"],
  ["circles", "Mei", "/circles"],
  ["event-after", "Mei", `/events/${IDS.coffee}`],
  ["host-attendance", "Olivia", `/host/events/${IDS.coffee}`, async (p) => { await p.getByRole("tab", { name: "Attendance" }).click(); }],
  ["admin-queue", "Ada (Admin)", "/admin"],
];

for (const [name, persona, path, act] of cases) {
  test(`visual: ${name}`, async ({ page }) => {
    await signIn(page, persona, path);
    await page.waitForLoadState("networkidle");
    await page.clock.runFor(1500);
    if (act) await act(page);
    await expect(page.locator("main")).toBeVisible();
    await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true });
  });
}
