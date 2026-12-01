import type { Page } from "@playwright/test";

/** Freeze time, then sign in through both steps as a seeded persona. */
export async function signIn(page: Page, persona: string, path?: string) {
  await page.clock.install({ time: new Date("2026-11-17T10:00:00+08:00") });
  await page.goto("/login?mock_reset=1");
  await page.getByLabel("Demo access code").fill("demo");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: `Continue as ${persona}`, exact: true }).click();
  await page.waitForURL(/discover|onboarding/);
  // Load the target page directly: with the clock frozen, a client-side transition can stall.
  await page.goto(path ?? page.url());
  await page.locator("main").first().waitFor();
}

/** Discover opens on One at a time (ux.md §12.2); the list's own tests switch to it first (UX-062). */
export async function openList(page: Page) {
  await page.getByRole("tab", { name: "List" }).click();
}

export const IDS = {
  coffee: "00000000-0000-4000-8003-000000000001",
  pricing: "00000000-0000-4000-8003-000000000002",
  table: "00000000-0000-4000-8002-000000000001",
  samLily: "00000000-0000-4000-8006-000000000001",
};
