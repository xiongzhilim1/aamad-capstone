import { expect, test, type Page } from "@playwright/test";
import { IDS, signIn } from "./helpers";

/**
 * Admin: create a circle (ux.md §2, UX-017 to UX-023), against the mocked API.
 * Each test runs at 375, 768 and 1280 unless it says otherwise.
 */

const ADMIN = "Ada (Admin)";
const SETTINGS_HELP = [
  "Shown on the circle. Joining never adds faith to anyone's profile.",
  "For people who share a background. Found by browsing only; never used in suggestions.",
];

const nameBox = (page: Page) => page.getByRole("textbox", { name: "Name", exact: true });
const purposeBox = (page: Page) => page.getByRole("textbox", { name: "What the circle is for" });
const createButton = (page: Page) => page.getByRole("button", { name: /^(Create circle|Creating circle…)$/ });
const picker = (page: Page) => page.getByRole("dialog", { name: "Choose a facilitator" });

async function chooseFacilitator(page: Page, search: string, row: RegExp) {
  await page.getByRole("button", { name: /^(Choose a facilitator|Change facilitator)$/ }).click();
  await expect(picker(page)).toBeVisible();
  await picker(page).getByRole("searchbox", { name: "Search by name" }).fill(search);
  await picker(page).getByRole("button", { name: row }).click();
  await expect(picker(page)).toBeHidden();
}

async function fillRequired(page: Page, name = "Retail founders, Kowloon") {
  await nameBox(page).fill(name);
  await purposeBox(page).fill("Shop owners comparing notes on rent, staffing and footfall, once a month.");
}

/** Sign out and in as another persona without reseeding the mock (its state is per tab). */
async function switchPersona(page: Page, persona: string) {
  await page.goto("/me/profile");
  await page.getByRole("main").getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(/\/login/);
  // The demo access step is remembered for the browser session, so the persona list may show at once.
  const code = page.getByLabel("Demo access code");
  const personaButton = page.getByRole("button", { name: `Continue as ${persona}`, exact: true });
  await expect(code.or(personaButton)).toBeVisible();
  if (await code.isVisible()) {
    await code.fill("demo");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
  }
  await page.getByRole("button", { name: `Continue as ${persona}`, exact: true }).click();
  await page.waitForURL(/discover|onboarding/);
}

test.describe("UX-017: admin-only entry and refusal", () => {
  test("the admin sees New circle as a secondary button with the shield icon", async ({ page }) => {
    await signIn(page, ADMIN, "/circles");
    const entry = page.getByRole("link", { name: "New circle" });
    await expect(entry).toBeVisible();
    await expect(entry.locator("svg")).toHaveCount(1);
    await expect(entry).not.toHaveClass(/bg-accent/);
    await expect(entry).toHaveClass(/border-ink/);
    await entry.click();
    await expect(page).toHaveURL(/\/circles\/new$/);
    await expect(page.getByRole("heading", { level: 1, name: "New circle" })).toBeVisible();
  });

  for (const persona of ["Mei", "Olivia", "Felix"]) {
    test(`${persona} sees no New circle, and /circles/new refuses without the form`, async ({ page }) => {
      await signIn(page, persona, "/circles");
      await expect(page.getByRole("article").first()).toBeVisible();
      await expect(page.getByRole("link", { name: "New circle" })).toHaveCount(0);
      await page.goto("/circles/new");
      await expect(page.getByText("Only the admin can create circles.")).toBeVisible();
      await expect(page.getByRole("link", { name: "Back to Circles" })).toBeVisible();
      await expect(nameBox(page)).toHaveCount(0);
      await expect(createButton(page)).toHaveCount(0);
    });
  }
});

test("UX-018: the form offers every field with the API defaults and the Settings help verbatim", async ({ page }) => {
  await signIn(page, ADMIN, "/circles/new");
  await expect(nameBox(page)).toBeVisible();
  await expect(purposeBox(page)).toBeVisible();
  await expect(page.getByText("0 of 400 characters.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Choose a facilitator" })).toBeVisible();
  const topics = page.getByRole("group", { name: "Topics" });
  await expect(topics).toContainText("Choose up to 6. 0 chosen.");
  await expect(page.getByLabel("How people join")).toHaveValue("approval");
  await expect(page.getByLabel("Who sees the member list")).toHaveValue("members");
  await expect(page.getByLabel("Who sees the member list").locator("option")).toHaveText(["Anyone signed in", "Members only", "Only the facilitator"]);
  await expect(page.getByLabel(/^Area/)).toHaveValue("");
  await expect(page.getByLabel(/^Meets/)).toHaveValue("");

  // Topics stop at six.
  const chips = topics.getByRole("button");
  for (let i = 0; i < 7; i++) await chips.nth(i).click();
  await expect(topics).toContainText("6 chosen.");
  await expect(chips.nth(6)).toHaveAttribute("aria-pressed", "false");

  // A label field shows only while its toggle is on.
  for (const help of SETTINGS_HELP) await expect(page.getByText(help, { exact: true })).toBeVisible();
  await expect(page.getByLabel(/^Faith label/)).toHaveCount(0);
  await page.getByLabel("Faith-centred circle").check();
  await expect(page.getByLabel(/^Faith label/)).toBeVisible();
  await page.getByLabel("Faith-centred circle").uncheck();
  await expect(page.getByLabel(/^Faith label/)).toHaveCount(0);
  await page.getByLabel("Community circle").check();
  await expect(page.getByLabel(/^Community label/)).toBeVisible();
  await expect(page.getByText("For example, Filipino.")).toBeVisible();

  // The same help text as the circle's Settings tab.
  await page.goto(`/circles/${IDS.table}`);
  await page.getByRole("tab", { name: "Settings" }).click();
  for (const help of SETTINGS_HELP) await expect(page.getByText(help, { exact: true })).toBeVisible();
});

test.describe("UX-019: facilitator picker", () => {
  test("searches by name, pins the admin first as (you), lists the rest alphabetically with roles", async ({ page }) => {
    await signIn(page, ADMIN, "/circles/new");
    await page.getByRole("button", { name: "Choose a facilitator" }).click();
    const sheet = picker(page);
    const search = sheet.getByRole("searchbox", { name: "Search by name" });
    await expect(search).toBeFocused();
    const rows = sheet.getByRole("listitem");
    await expect(rows.first()).toContainText("Ada (Admin) (you)");
    const names = (await sheet.locator("li button > span:first-child > span:first-child").allTextContents()).slice(1);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" })));
    await expect(sheet.getByRole("status")).toHaveText(`${await rows.count()} people match`);
    await expect(rows.filter({ hasText: "Felix" })).toContainText("Facilitator");
    await expect(rows.filter({ hasText: "Felix" })).toContainText("Seasoned entrepreneur");
    await expect(sheet).not.toContainText(/recommended|top match|best/i);

    await search.fill("  FEL ");
    await expect(rows).toHaveCount(1);
    await expect(sheet.getByRole("status")).toHaveText("1 person matches");
    await search.fill("");

    // Escape leaves the previous choice untouched and returns focus to the field.
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(page.getByRole("button", { name: "Choose a facilitator" })).toBeFocused();
  });

  test("keyboard only: open, search, choose, and focus lands on Change", async ({ page }, info) => {
    test.skip(info.project.name !== "laptop", "keyboard pass is run once, at 1280");
    await signIn(page, ADMIN, "/circles/new");
    await purposeBox(page).focus();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Choose a facilitator" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(picker(page).getByRole("searchbox")).toBeFocused();
    await page.keyboard.type("mei");
    await expect(picker(page).getByRole("listitem")).toHaveCount(1);
    await page.keyboard.press("Tab");
    await expect(picker(page).getByRole("button", { name: /^Mei/ })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(picker(page)).toBeHidden();
    await expect(page.getByRole("button", { name: "Change facilitator" })).toBeFocused();
    // Escape after a choice keeps it.
    await page.keyboard.press("Enter");
    await expect(picker(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Change facilitator" })).toBeFocused();
    await expect(page.getByText(/^Mei will see this circle's Applicants and Settings/)).toBeVisible();
  });

  test("loading, error with retry, and no match with clear search", async ({ page }) => {
    await signIn(page, ADMIN, "/circles/new?mock_fail=1&mock_fail_on=GET%20/admin/users");
    // Loading: hold the mock's response time still.
    const now = await page.evaluate(() => Date.now());
    await page.clock.pauseAt(now + 50);
    await page.getByRole("button", { name: "Choose a facilitator" }).click();
    await expect(picker(page).getByRole("status", { name: "Loading people" })).toBeVisible();
    await expect(picker(page).getByText("Loading people", { exact: true })).toBeVisible();
    await page.clock.resume();

    await expect(picker(page).getByText("We couldn't load people.")).toBeVisible();
    await picker(page).getByRole("button", { name: "Try again" }).click();
    await expect(picker(page).getByRole("listitem").first()).toContainText("(you)");

    await picker(page).getByRole("searchbox").fill("xyz");
    await expect(picker(page).getByText('No one matches "xyz".')).toBeVisible();
    await expect(picker(page).getByText("Check the spelling.")).toBeVisible();
    await picker(page).getByRole("button", { name: "Clear search" }).click();
    await expect(picker(page).getByRole("searchbox")).toHaveValue("");
    await expect(picker(page).getByRole("searchbox")).toBeFocused();
    // The form behind stays usable after closing.
    await picker(page).getByRole("button", { name: "Close" }).click();
    await nameBox(page).fill("Still here");
    await expect(nameBox(page)).toHaveValue("Still here");
  });
});

test("UX-020: the consequence note names what the facilitator gets, or says you become a member", async ({ page }) => {
  await signIn(page, ADMIN, "/circles/new");
  await chooseFacilitator(page, "felix", /^Felix/);
  await expect(page.getByText("Felix", { exact: true })).toBeVisible();
  await expect(page.getByText(
    "Felix will see this circle's Applicants and Settings, and can open the Private: matching fields of its members and applicants. Each view is logged. They won't get a message about this, so let them know.",
  )).toBeVisible();
  await chooseFacilitator(page, "ada", /\(you\)/);
  await expect(page.getByText("You'll facilitate this circle and become a member of it.")).toBeVisible();
  await expect(page.getByText(/won't get a message/)).toHaveCount(0);
});

test.describe("UX-021: validation and refused or failed creates keep the input", () => {
  test("empty submit shows three field messages and focuses Name; then Purpose; then Facilitator", async ({ page }) => {
    await signIn(page, ADMIN, "/circles/new");
    await createButton(page).click();
    for (const msg of ["Give the circle a name.", "Say what the circle is for.", "Choose a facilitator."]) {
      await expect(page.getByText(msg)).toBeVisible();
    }
    await expect(nameBox(page)).toBeFocused();
    await expect(nameBox(page)).toHaveAttribute("aria-invalid", "true");
    await nameBox(page).fill("Retail founders");
    await expect(page.getByText("Give the circle a name.")).toBeHidden();
    await createButton(page).click();
    await expect(purposeBox(page)).toBeFocused();
    await purposeBox(page).fill("Monthly notes.");
    await createButton(page).click();
    await expect(page.getByRole("button", { name: "Choose a facilitator" })).toBeFocused();
    await expect(page).toHaveURL(/\/circles\/new$/);
  });

  test("422 lands on the named field", async ({ page }) => {
    await signIn(page, ADMIN, "/circles/new?mock_fail=1&mock_fail_status=422&mock_fail_on=POST%20/circles");
    await fillRequired(page);
    await chooseFacilitator(page, "felix", /^Felix/);
    await createButton(page).click();
    await expect(page.getByText("The server didn't accept this name.")).toBeVisible();
    await expect(nameBox(page)).toBeFocused();
    await expect(nameBox(page)).toHaveValue("Retail founders, Kowloon");
    await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  });

  test("404 lands on Facilitator and keeps every answer", async ({ page }) => {
    await signIn(page, ADMIN, "/circles/new?mock_fail=1&mock_fail_status=404&mock_fail_on=POST%20/circles");
    await fillRequired(page);
    await chooseFacilitator(page, "felix", /^Felix/);
    await createButton(page).click();
    await expect(page.getByText("We couldn't find that person. Choose someone else.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Change facilitator" })).toBeFocused();
    await expect(page.getByText("Felix", { exact: true })).toBeVisible();
    await expect(nameBox(page)).toHaveValue("Retail founders, Kowloon");
  });

  test("403 shows the banner with Back to Circles", async ({ page }) => {
    await signIn(page, ADMIN, "/circles/new?mock_fail=1&mock_fail_status=403&mock_fail_on=POST%20/circles");
    await fillRequired(page);
    await chooseFacilitator(page, "felix", /^Felix/);
    await createButton(page).click();
    const banner = page.getByRole("alert").filter({ hasText: "Only the admin can create circles. Nothing was saved." });
    await expect(banner).toBeVisible();
    await expect(banner.getByRole("link", { name: "Back to Circles" })).toBeVisible();
    await expect(nameBox(page)).toHaveValue("Retail founders, Kowloon");
  });

  test("network failure shows the banner; Try again creates it", async ({ page }) => {
    await signIn(page, ADMIN, "/circles/new?mock_fail=1&mock_fail_status=network&mock_fail_on=POST%20/circles");
    await fillRequired(page);
    await chooseFacilitator(page, "felix", /^Felix/);
    await createButton(page).click();
    const banner = page.getByRole("alert").filter({ hasText: "Couldn't create the circle. Nothing was saved, and your answers are still here." });
    await expect(banner).toBeVisible();
    await expect(purposeBox(page)).toHaveValue(/Shop owners/);
    await banner.getByRole("button", { name: "Try again" }).click();
    await expect(page).toHaveURL(/\/circles\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { level: 1, name: "Retail founders, Kowloon" })).toBeVisible();
  });
});

test.describe("UX-022: busy, success and replace", () => {
  test("another person: busy state, one create only, toast, tabs, Back to the list; Felix then manages it", async ({ page }) => {
    await signIn(page, ADMIN, "/circles");
    await page.getByRole("link", { name: "New circle" }).click();
    await fillRequired(page);
    await chooseFacilitator(page, "felix", /^Felix/);

    const now = await page.evaluate(() => Date.now());
    await page.clock.pauseAt(now + 50);
    await createButton(page).click();
    await expect(createButton(page)).toHaveText("Creating circle…");
    await expect(createButton(page)).toBeDisabled();
    await expect(page.getByRole("button", { name: "Cancel" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Change facilitator" })).toBeDisabled();
    await nameBox(page).press("Enter"); // a second submit is ignored
    await page.clock.resume();

    await expect(page).toHaveURL(/\/circles\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("status").filter({ hasText: "Circle created. Felix facilitates it." })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Retail founders, Kowloon" })).toBeVisible();
    await expect(page.getByRole("tab")).toHaveText(["About", "Applicants", "Settings"]);
    await expect(page.getByRole("tab", { name: "About" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("section[aria-labelledby=members]").getByText("Felix · Facilitator")).toBeVisible();
    // H-011: the admin manages the new circle but is not invited to join it.
    await expect(page.getByText("You manage this circle as the admin.")).toBeVisible();
    await expect(page.getByRole("button", { name: /join/i })).toHaveCount(0);

    await page.goBack();
    await expect(page).toHaveURL(/\/circles$/);
    await expect(page.getByRole("article", { name: "Retail founders, Kowloon" })).toHaveCount(1);
    await expect(page.getByRole("article")).toHaveCount(4);

    await switchPersona(page, "Felix");
    await page.goto("/circles");
    const card = page.getByRole("article", { name: "Retail founders, Kowloon" });
    await expect(card.getByText("You facilitate this")).toBeVisible();
    await card.getByRole("link").first().click();
    await expect(page.getByText("You facilitate this circle")).toBeVisible();
    await expect(page.getByRole("tab", { name: /Applicants/ })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Settings" })).toBeVisible();
  });

  test("themselves: toast says you facilitate it, and the facilitator chip shows", async ({ page }) => {
    await signIn(page, ADMIN, "/circles/new");
    await fillRequired(page, "Admin's own circle");
    await chooseFacilitator(page, "ada", /\(you\)/);
    await createButton(page).click();
    await expect(page.getByRole("status").filter({ hasText: "Circle created. You facilitate it." })).toBeVisible();
    await expect(page.getByText("You facilitate this circle")).toBeVisible();
    await expect(page.getByRole("button", { name: /join/i })).toHaveCount(0);
    await expect(page.getByText("1 member", { exact: true })).toBeVisible();
  });
});

test.describe("UX-023: cancel and discard", () => {
  test("Cancel with an untouched form leaves at once", async ({ page }) => {
    await signIn(page, ADMIN, "/circles/new");
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page).toHaveURL(/\/circles$/);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("with input, Cancel and the back link ask first, focus Keep editing, and Discard starts fresh", async ({ page }) => {
    await signIn(page, ADMIN, "/circles/new");
    await nameBox(page).fill("Half-written");
    await page.getByRole("button", { name: "Cancel" }).click();
    const dialog = page.getByRole("dialog", { name: "Discard this circle?" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Nothing has been saved yet.");
    await expect(dialog.getByRole("button", { name: "Keep editing" })).toBeFocused();
    await dialog.getByRole("button", { name: "Keep editing" }).click();
    await expect(nameBox(page)).toHaveValue("Half-written");

    await page.getByRole("main").getByRole("link", { name: "Circles", exact: true }).click();
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(/\/circles\/new$/);
    await dialog.getByRole("button", { name: "Discard" }).click();
    await expect(page).toHaveURL(/\/circles$/);

    // The page held in the background is reset: a new visit starts empty.
    await page.getByRole("link", { name: "New circle" }).click();
    await expect(page).toHaveURL(/\/circles\/new$/);
    await expect(nameBox(page)).toHaveValue("");
  });
});
