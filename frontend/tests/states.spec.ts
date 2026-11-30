import { expect, test, type Page } from "@playwright/test";
import { openList, signIn } from "./helpers";

/**
 * Failure and waiting states that ux.md §5 requires but the first review only reached by hand
 * (ux-review.md F-016). Each runs at 375, 768 and 1280.
 */

const suggestButton = (page: Page) => page.getByRole("button", { name: /Suggest (people|again)/ });
const aiCards = (page: Page) => page.getByRole("article").filter({ hasText: "Suggested by AI" });
/** Phones show Cancel in the banner, wider screens beside the Suggest button; only one is visible. */
const visibleCancel = (page: Page) => page.getByRole("button", { name: "Cancel", exact: true }).filter({ visible: true });

test.describe("Discover: Suggest states", () => {
  test("slow, then cancel: says it is still looking, and Cancel changes nothing", async ({ page }) => {
    await signIn(page, "Mei", "/discover?mock_ai=slow");
    await openList(page);
    await expect(page.getByRole("article").first()).toBeVisible();
    const before = await page.getByRole("article").count();
    await suggestButton(page).click();
    await expect(page.getByText("The filters still work while you wait.")).toBeVisible();
    await page.clock.fastForward(5500);
    await expect(page.getByText("Still looking. This can take up to 15 seconds.")).toBeVisible();
    await visibleCancel(page).click();
    await expect(page.getByText("Finding people for you…")).toBeHidden();
    await expect(page.locator("#results-heading + p")).toHaveText("From your filters");
    await expect(page.getByRole("article")).toHaveCount(before);
    await expect(aiCards(page)).toHaveCount(0);
    await expect(suggestButton(page)).toBeEnabled();
  });

  test("partial: shows fewer suggestions and never says how many were dropped", async ({ page }) => {
    await signIn(page, "Mei", "/discover");
    await openList(page);
    await suggestButton(page).click();
    await expect(aiCards(page).first()).toBeVisible();
    const full = await aiCards(page).count();

    await page.goto("/discover?mock_ai=partial");
    await openList(page);
    await suggestButton(page).click();
    await expect(aiCards(page).first()).toBeVisible();
    const partial = await aiCards(page).count();
    expect(partial).toBeGreaterThan(0);
    expect(partial).toBeLessThan(full);
    await expect(page.locator("main")).not.toContainText(/removed|filtered out|hidden|dropped|withheld/i);
  });

  test("timeout: falls back to filter results and lets the person try again", async ({ page }) => {
    await signIn(page, "Mei", "/discover?mock_ai=ai_timeout");
    await openList(page);
    await suggestButton(page).click();
    await expect(page.getByText("Suggestions didn't work this time.")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/This took too long, so we stopped\. Nothing was lost\./)).toBeVisible();
    await expect(page.locator("#results-heading + p")).toHaveText("From your filters");
    await expect(page.getByRole("article").first()).toBeVisible();
    await expect(suggestButton(page)).toBeEnabled();
  });

  test("no candidates: says so in words, filter results stay", async ({ page }) => {
    await signIn(page, "Mei", "/discover?mock_ai=no_candidates");
    await openList(page);
    await suggestButton(page).click();
    await expect(page.getByText("No suggestions yet.")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/There is nobody to suggest yet/)).toBeVisible();
    await expect(page.getByRole("article").first()).toBeVisible();
    await expect(suggestButton(page)).toBeEnabled();
  });
});

test.describe("Profile assistant states", () => {
  const TEXT = "I run a small bakery and want to learn marketing from other owners.";
  const box = (page: Page) => page.getByLabel("Tell us about your business, in your own words");

  test("fallback: opens tag picking by hand and keeps the text", async ({ page }) => {
    await signIn(page, "Mei", "/me/profile?mock_ai=ai_unavailable");
    await box(page).fill(TEXT);
    await page.getByRole("button", { name: "Summarise", exact: true }).click();
    await expect(page.getByText("The assistant didn't work this time.")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/Your text is still here, and you can pick tags by hand below\./)).toBeVisible();
    await expect(box(page)).toHaveValue(TEXT);
    await expect(page.getByRole("heading", { name: "Pick your tags by hand" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Save these" })).toBeVisible();
  });

  test("rate limited: gives the retry time in words", async ({ page }) => {
    await signIn(page, "Mei", "/me/profile?mock_ai=rate_limited");
    await box(page).fill(TEXT);
    await page.getByRole("button", { name: "Summarise", exact: true }).click();
    await expect(page.getByText(/Try again at \d\d:\d\d\./)).toBeVisible({ timeout: 10_000 });
    await expect(box(page)).toHaveValue(TEXT);
  });

  test("slow, then cancel: keeps the text and saves nothing", async ({ page }) => {
    await signIn(page, "Mei", "/me/profile?mock_ai=slow");
    await box(page).fill(TEXT);
    await page.getByRole("button", { name: "Summarise", exact: true }).click();
    await expect(page.getByText("Summarising your text…")).toBeVisible();
    await expect(page.getByText(/Nothing is saved yet\./)).toBeVisible();
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(page.getByText("Summarising your text…")).toBeHidden();
    await expect(box(page)).toHaveValue(TEXT);
    await expect(page.getByRole("heading", { name: "Draft, not saved yet" })).toBeHidden();
    await expect(page.getByRole("button", { name: "Summarise", exact: true })).toBeEnabled();
  });

  test("failed save: says so, keeps the draft, and saving again works", async ({ page }) => {
    await signIn(page, "Mei", "/me/profile");
    await box(page).fill(TEXT);
    await page.getByRole("button", { name: "Summarise", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Draft, not saved yet" })).toBeVisible({ timeout: 10_000 });

    // The server holds the draft, so a reload with one failing write brings it back.
    await page.goto("/me/profile?mock_fail=1");
    await expect(page.getByRole("heading", { name: "Draft, not saved yet" })).toBeVisible();
    await page.getByRole("button", { name: "Save these" }).click();
    await expect(page.getByText("We couldn't save these.")).toBeVisible();
    await expect(page.getByText(/Something went wrong on our side\. Nothing was lost; please try again\./)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Draft, not saved yet" })).toBeVisible();

    await page.getByRole("button", { name: "Save these" }).click();
    await expect(page.getByText("Saved to your profile.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Draft, not saved yet" })).toBeHidden();
  });
});
