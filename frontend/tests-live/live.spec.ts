import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * MVP journeys end to end: browser → Next.js /api rewrite → FastAPI → Postgres.
 * Runs in order on a freshly reseeded database (see playwright.live.config.ts).
 *
 * Read-only by default against a remote LIVE_BASE_URL (for example the deployed demo): tests
 * that change shared state, or that call the model (Suggest, Summarise), are skipped. Set
 * LIVE_ALLOW_WRITES=1 to run them on a remote target (only on a database you will reseed), or
 * LIVE_READONLY=1 to force read-only mode on localhost too.
 */

const CODE = process.env.DEMO_ACCESS_CODE ?? "";
const EVENT_CODE = process.env.SEED_EVENT_CODE ?? "CAFE42";
const BASE_URL = process.env.LIVE_BASE_URL ?? "http://localhost:3000";
const IS_LOCAL = ["localhost", "127.0.0.1", "[::1]"].includes(new URL(BASE_URL).hostname);
const WRITES = process.env.LIVE_READONLY !== "1" && (IS_LOCAL || process.env.LIVE_ALLOW_WRITES === "1");

/** Call first in any test that changes shared state or spends model budget. */
function needsWrites() {
  test.skip(!WRITES, "changes shared state or calls the model: read-only run (set LIVE_ALLOW_WRITES=1 on a reseedable database)");
}

test.beforeAll(() => {
  if (!CODE) throw new Error("Set DEMO_ACCESS_CODE to the backend's demo access code.");
});

/** Next.js 16 keeps the previous route mounted but hidden, so match only what is on screen. */
const visible = (l: Locator) => l.filter({ visible: true });

async function signIn(page: Page, persona: string) {
  await page.goto("/login");
  await page.getByLabel("Demo access code").fill(CODE);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: `Continue as ${persona}`, exact: true }).click();
  await page.waitForURL(/discover|onboarding/);
}

/** Every response the browser got from /api, so a test can assert on status codes. */
function recordApi(page: Page) {
  const seen: { method: string; path: string; status: number }[] = [];
  page.on("response", (r) => {
    const url = new URL(r.url());
    if (url.pathname.startsWith("/api/")) seen.push({ method: r.request().method(), path: url.pathname, status: r.status() });
  });
  return seen;
}

test("sign-in: a wrong code is refused, the right one leads to the persona picker and a cookie session", async ({ page, context, baseURL }) => {
  await page.goto("/login");
  await page.getByLabel("Demo access code").fill("definitely-wrong");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByText("That access code didn't work.")).toBeVisible();

  await signIn(page, "Mei");
  await expect(page).toHaveURL(/\/discover/);
  const cookie = (await context.cookies()).find((c) => c.name === "pc_session");
  expect(cookie, "session cookie set on the frontend origin").toBeTruthy();
  const origin = new URL(baseURL ?? BASE_URL);
  expect(cookie!.httpOnly).toBe(true);
  // Host-only cookie on the frontend origin (set through the /api rewrite, not the backend host).
  expect(cookie!.domain).toBe(origin.hostname);
  expect(cookie!.sameSite).toBe("Lax");
  if (origin.protocol === "https:") expect(cookie!.secure, "Secure on https").toBe(true);
});

test("sign-out ends the session and gated pages send you to sign-in", async ({ page }) => {
  await signIn(page, "Mei");
  await page.goto("/me/profile");
  await page.getByRole("main").getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(/\/login/);
  await page.goto("/connections");
  await page.waitForURL(/\/login/);
});

test("onboarding: four steps save through the API and finish on Discover, not listed", async ({ page }) => {
  needsWrites();
  await signIn(page, "Tom");
  await page.goto("/onboarding/1");
  await expect(page.getByRole("heading", { name: "What should people call you?" })).toBeVisible();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.waitForURL(/onboarding\/2/);
  await page.getByRole("button", { name: "Skip for now" }).click();
  await page.waitForURL(/onboarding\/3/);
  await page.getByRole("button", { name: "Continue without saving tags" }).click();
  await page.waitForURL(/onboarding\/4/);
  await expect(page.getByRole("radio", { name: /Not listed/ })).toBeChecked();
  await page.getByRole("button", { name: "Finish" }).click();
  await page.waitForURL(/\/discover/);
});

test("profile: save a field and reload it; no draft is a quiet 404", async ({ page }) => {
  needsWrites();
  const api = recordApi(page);
  await signIn(page, "Mei");
  await page.goto("/me/profile");
  await expect(page.getByRole("heading", { name: "About you" })).toBeVisible();
  // GET /me/profile/draft with no draft: 404, and the page shows no error for it.
  await expect.poll(() => api.find((r) => r.path === "/api/me/profile/draft" && r.method === "GET")?.status).toBe(404);
  await expect(page.getByText(/We couldn't/)).toHaveCount(0);

  const summary = page.getByLabel("One-line summary");
  await summary.fill("Bakery owner learning to price and market (live integration check).");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("One-line summary")).toHaveValue("Bakery owner learning to price and market (live integration check).");
});

test("profile assistant: Summarise returns a draft or the manual fallback, never an error", async ({ page }) => {
  needsWrites();
  await signIn(page, "Mei");
  await page.goto("/me/profile");
  const box = page.getByLabel("Tell us about your business, in your own words");
  const text = "I run a small bakery in Kowloon and want to learn pricing and marketing from other owners.";
  await box.fill(text);
  await page.getByRole("button", { name: "Summarise", exact: true }).click();
  const draft = page.getByRole("heading", { name: "Draft, not saved yet" });
  const fallback = page.getByText("The assistant didn't work this time.");
  await expect(draft.or(fallback)).toBeVisible({ timeout: 30_000 });
  await expect(box).toHaveValue(text);
  if (await draft.isVisible()) {
    // The server holds the draft for this session, so a reload brings it back (GET /me/profile/draft).
    await page.reload();
    await expect(draft).toBeVisible();
    await page.getByRole("button", { name: "Save these" }).click();
    await expect(page.getByText("Saved to your profile.")).toBeVisible();
    await expect(draft).toBeHidden();
  } else {
    await expect(page.getByRole("heading", { name: "Pick your tags by hand" })).toBeVisible();
  }
});

test("discover: filters narrow the list (read-only)", async ({ page }) => {
  await signIn(page, "Mei");
  await expect(page.getByRole("article").first()).toBeVisible();
  const before = await page.getByRole("article").count();
  await page.getByRole("button", { name: "Seasoned entrepreneur" }).click();
  await expect.poll(() => page.getByRole("article").count()).toBeLessThan(before);
  await page.getByRole("button", { name: "Seasoned entrepreneur" }).click();
  await expect.poll(() => page.getByRole("article").count()).toBe(before);
});

test("discover: filters narrow the list; Suggest returns AI cards or the filter fallback", async ({ page }) => {
  needsWrites(); // Suggest may call the model and counts against Mei's hourly limit.
  const api = recordApi(page);
  await signIn(page, "Mei");
  await expect(page.getByRole("article").first()).toBeVisible();
  const before = await page.getByRole("article").count();
  await page.getByRole("button", { name: "Seasoned entrepreneur" }).click();
  await expect.poll(() => page.getByRole("article").count()).toBeLessThan(before);
  await page.getByRole("button", { name: "Seasoned entrepreneur" }).click();
  await expect.poll(() => page.getByRole("article").count()).toBe(before);

  await page.getByRole("button", { name: /Suggest people/ }).click();
  const ai = page.getByText("Suggested by AI · you decide who to contact");
  const fallback = page.getByText(/Suggestions are unavailable right now|Suggestions didn't work this time|No suggestions yet|That's the limit for this hour/).first();
  await expect(ai.or(fallback)).toBeVisible({ timeout: 30_000 });
  expect(api.find((r) => r.path === "/api/suggestions")?.status).toBe(200);
  await expect(page.getByRole("article").first()).toBeVisible();
});

test("connections: accept a request, then share contact details", async ({ page }) => {
  needsWrites();
  await signIn(page, "Mei");
  await page.goto("/connections");
  await expect(page.getByRole("heading", { name: "Needs your reply" })).toBeVisible();
  await page.getByRole("button", { name: "Accept", exact: true }).first().click();
  await expect(page.getByRole("status").filter({ hasText: /You and Ravi are connected\./ })).toBeVisible();
  await page.getByRole("link", { name: /Ravi/ }).first().click();
  await page.waitForURL(/\/connections\/[0-9a-f-]{36}/);
  await page.getByRole("button", { name: "Share my contact details" }).click();
  await expect(page.getByText(/You: sharing · Ravi: not yet/)).toBeVisible();
});

test("connections: ask to connect from Discover shows as Requested", async ({ page }) => {
  needsWrites();
  await signIn(page, "Sam");
  const card = page.getByRole("article").filter({ has: page.getByRole("button", { name: "Ask to connect" }) }).first();
  const name = (await card.getByRole("heading").first().textContent())?.trim() ?? "";
  await card.getByRole("button", { name: "Ask to connect" }).click();
  await expect(page.getByRole("status").filter({ hasText: `Request sent to ${name}.` })).toBeVisible();
  await page.goto("/connections");
  await expect(page.getByRole("heading", { name: "Waiting on them" })).toBeVisible();
  await expect(page.getByText(name).first()).toBeVisible();
});

test("circles: ask to join, the facilitator approves an applicant", async ({ page, browser }) => {
  needsWrites();
  await signIn(page, "Ken");
  await page.goto("/circles");
  await page.getByRole("link", { name: /Founders' Table/ }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Founders' Table" })).toBeVisible();
  await visible(page.getByRole("button", { name: "Ask to join" })).click();
  await expect(page.getByText("Asked to join · waiting for the facilitator")).toBeVisible();

  const felix = await (await browser.newContext()).newPage();
  await signIn(felix, "Felix");
  await felix.goto("/circles");
  await felix.getByRole("link", { name: /Founders' Table/ }).first().click();
  await visible(felix.getByRole("tab", { name: /Applicants/ })).click();
  const ken = felix.getByRole("heading", { name: "Ken" }).locator("xpath=../..");
  await expect(ken).toBeVisible();
  await expect(felix.getByRole("heading", { name: "Ravi" })).toBeVisible();
  await ken.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(felix.getByRole("heading", { name: "Ken" })).toBeHidden();

  await page.reload();
  await expect(visible(page.getByText("You're a member"))).toBeVisible();
});

test("events: published events are listed; unpublished events are not (read-only)", async ({ page }) => {
  await signIn(page, "Sam");
  await page.goto("/events");
  await expect(visible(page.getByRole("link", { name: /Founders' Table Open Evening/ }))).toBeVisible();
  await expect(visible(page.getByRole("link", { name: /Pricing Workshop/ }))).toHaveCount(0);
});

test("events: register for an upcoming event; unpublished events are not found", async ({ page }) => {
  needsWrites(); // Sam's registration for Founders' Table Open Evening.
  await signIn(page, "Sam");
  await page.goto("/events");
  await expect(visible(page.getByRole("link", { name: /Founders' Table Open Evening/ }))).toBeVisible();
  // Submitted, not yet approved: never listed (AC-006).
  await expect(visible(page.getByRole("link", { name: /Pricing Workshop/ }))).toHaveCount(0);
  await visible(page.getByRole("link", { name: /Founders' Table Open Evening/ })).click();
  await visible(page.getByRole("tab", { name: "Going" })).click();
  await visible(page.getByRole("button", { name: "Register" })).click();
  await expect(visible(page.getByRole("button", { name: "Withdraw registration" }))).toBeVisible();
});

test("events: I was there with the event code, then the reconnection list", async ({ page }) => {
  needsWrites(); // Confirms Grace's attendance at Founders' Coffee Morning (event code CAFE42); not undoable in the UI.
  await signIn(page, "Grace");
  await page.goto("/events");
  await page.getByRole("tab", { name: "Past" }).click();
  await visible(page.getByRole("link", { name: /Founders' Coffee Morning/ })).click();
  await visible(page.getByRole("tab", { name: /After the event/ })).click();
  await page.getByRole("button", { name: "I was there" }).click();
  await page.getByLabel("Event code").fill("WRONG1");
  await page.getByRole("button", { name: "Confirm with code" }).click();
  await expect(page.getByRole("dialog").getByText("That code didn't work. Check with the host for the current code.")).toBeVisible();
  await page.getByLabel("Event code").fill(EVENT_CODE);
  await page.getByRole("button", { name: "Confirm with code" }).click();
  await expect(page.getByText(/Your attendance is confirmed \(by the event code\)/)).toBeVisible();
  await page.getByRole("button", { name: "Reconnect with people from this event" }).click();
  await expect(page.getByRole("heading", { name: "People from this event" })).toBeVisible();
  await expect(page.getByRole("article").first()).toBeVisible();
});

test("admin: approve the queued event, which then appears in the listing", async ({ page }) => {
  needsWrites();
  await signIn(page, "Ada (Admin)");
  await page.goto("/admin");
  await expect(page.getByText("Pricing Workshop for New Owners").first()).toBeVisible();
  await page.getByRole("button", { name: "Approve and publish" }).click();
  await expect(page.getByText("Approved, now published")).toBeVisible();
  await page.goto("/events");
  await expect(visible(page.getByRole("link", { name: /Pricing Workshop/ }))).toBeVisible();
});

test("admin area is refused to a member", async ({ page }) => {
  await signIn(page, "Sam");
  await page.goto("/admin");
  await expect(page.getByText("Only the admin can open this area.")).toBeVisible();
});

test("admin: create a circle naming Felix; Felix then sees Applicants and Settings", async ({ page, browser }) => {
  needsWrites();
  // No delete endpoint exists, so the circle stays: the name says what it is. Remove it by reseeding.
  const name = `Live check circle (test, ignore) ${Date.now()}`;
  const api = recordApi(page);
  await signIn(page, "Ada (Admin)");
  await page.goto("/circles");
  await visible(page.getByRole("link", { name: "New circle" })).click();
  await page.waitForURL(/\/circles\/new$/);
  await page.getByRole("textbox", { name: "Name", exact: true }).fill(name);
  await page.getByRole("textbox", { name: "What the circle is for" }).fill("Created by the live integration check.");
  await page.getByRole("button", { name: "Choose a facilitator" }).click();
  const sheet = page.getByRole("dialog", { name: "Choose a facilitator" });
  await sheet.getByRole("searchbox", { name: "Search by name" }).fill("felix");
  await sheet.getByRole("button", { name: /^Felix/ }).click();
  await visible(page.getByRole("button", { name: "Create circle" })).click();
  await page.waitForURL(/\/circles\/[0-9a-f-]{36}$/);
  expect(api.find((r) => r.method === "POST" && r.path === "/api/circles")?.status).toBe(201);
  await expect(page.getByRole("status").filter({ hasText: "Circle created. Felix facilitates it." })).toBeVisible();
  await expect(visible(page.getByRole("heading", { level: 1, name }))).toBeVisible();
  const circleUrl = page.url();

  const felix = await (await browser.newContext()).newPage();
  await signIn(felix, "Felix");
  await felix.goto(circleUrl);
  await expect(visible(felix.getByText("You facilitate this circle"))).toBeVisible();
  await expect(visible(felix.getByRole("tab", { name: /Applicants/ }))).toBeVisible();
  await expect(visible(felix.getByRole("tab", { name: "Settings" }))).toBeVisible();
});
