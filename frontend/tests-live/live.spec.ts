import { expect, test, webkit, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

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

/** Discover opens on One at a time (ux.md §12.2). */
const openList = (page: Page) => page.getByRole("tab", { name: "List" }).click();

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
  await openList(page);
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
  await openList(page);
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

test("discover: one at a time shows the API's avatars, and moving or Not now sends nothing (read-only)", async ({ page }) => {
  const api = recordApi(page);
  await signIn(page, "Mei");
  const card = page.getByRole("article");
  await expect(card).toHaveCount(1);
  await expect(card.locator("img")).toHaveAttribute("src", /\/avatars\/\d\d\.webp$/);
  expect(await card.locator("img").evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBe(192);
  await page.waitForLoadState("networkidle");
  const before = api.length;
  const first = await card.getAttribute("aria-label");
  await page.getByRole("button", { name: "Not now" }).click();
  await expect(card).not.toHaveAttribute("aria-label", first!);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Previous" }).click();
  expect(api.length).toBe(before);
  await page.reload();
  await expect(card).toHaveAttribute("aria-label", first!);
});

/** Presses Not now on every card; returns each request the browser made meanwhile. */
async function notNowThroughEveryCard(page: Page) {
  await expect(page.getByRole("article")).toHaveCount(1);
  await page.waitForLoadState("networkidle");
  const requests: string[] = [];
  page.on("request", (r) => requests.push(`${r.method()} ${new URL(r.url()).pathname}`));
  const end = page.getByRole("heading", { name: "That's everyone for now." });
  for (let i = 0; i < 60 && !(await end.isVisible()); i++) {
    await page.getByRole("button", { name: "Not now", exact: true }).click();
    await page.waitForTimeout(150); // links prefetch once they are on screen
  }
  await expect(end).toBeVisible();
  await page.waitForTimeout(1000);
  return requests;
}

// QA-007 (qa.md §9): only a production build prefetches links, so the mock suites cannot see this.
test("discover: Not now through every card makes no request at all (AC-042, read-only)", async ({ page }) => {
  await signIn(page, "Mei");
  expect(await notNowThroughEveryCard(page)).toEqual([]);
});

// QA-011 (qa.md §9): without a lifetime, WebKit asks again for a picture after a full load of the page.
test("discover: pictures are sent with a cache lifetime, and keep the security headers (read-only)", async ({ request }) => {
  const res = await request.get("/avatars/01.webp");
  expect(res.status()).toBe(200);
  const headers = res.headers();
  expect(headers["cache-control"]).toBe("public, max-age=86400");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  // Pages are not kept: only the pictures have the lifetime.
  expect((await request.get("/discover")).headers()["cache-control"]).not.toContain("max-age=86400");
});

// Opt-in: LIVE_WEBKIT=1 after `npx playwright install webkit`. WebKit refuses a Secure cookie on
// plain http, so a local backend needs COOKIE_SECURE=false.
test("discover: in WebKit, a reload and then Not now through every card makes no request at all (AC-042, read-only)", async () => {
  test.skip(process.env.LIVE_WEBKIT !== "1", "set LIVE_WEBKIT=1 to run WebKit");
  const browser = await webkit.launch();
  try {
    const page = await browser.newPage({ baseURL: BASE_URL, viewport: { width: 1280, height: 800 } });
    await signIn(page, "Mei");
    await expect(page.getByRole("article")).toHaveCount(1);
    await page.waitForLoadState("networkidle");
    await page.reload();
    expect(await notNowThroughEveryCard(page)).toEqual([]);
  } finally {
    await browser.close();
  }
});

// The other half of QA-007: a card's link still prefetches once the person turns to it.

/** Signed in on Discover's first card with the page at rest; `got` fills with every later request's path. */
async function quietDiscover(page: Page, persona: string) {
  await signIn(page, persona);
  await expect(page.getByRole("article")).toHaveCount(1);
  await page.waitForLoadState("networkidle");
  const got: string[] = [];
  page.on("request", (r) => got.push(new URL(r.url()).pathname));
  return got;
}
/** Moves with the keyboard, so the pointer stays where it is. */
const press = (page: Page, button: "Next" | "Previous") => page.getByRole("button", { name: button, exact: true }).press("Enter");
/** Moves on until the card has this link; null when no card has it. */
async function toLink(page: Page, href: RegExp) {
  const end = page.getByRole("heading", { name: "That's everyone for now." });
  for (let i = 0; i < 60 && !(await end.isVisible()); i++) {
    for (const a of await page.getByRole("article").getByRole("link").all())
      if (href.test((await a.getAttribute("href")) ?? "")) return a;
    await press(page, "Next");
  }
  return null;
}
async function toCircle(page: Page) {
  const link = (await toLink(page, /^\/circles\/[0-9a-f-]{36}$/))!;
  expect(link, "a circle's card").toBeTruthy();
  return { link: page.getByRole("article").locator("h2").getByRole("link"), path: (await link.getAttribute("href"))! };
}
/** Long enough for a prefetch that should not happen. */
const settle = (page: Page) => page.waitForTimeout(700);

for (const [kind, persona, href] of [
  ["person", "Sam", /^\/connections\/[0-9a-f-]{36}$/],
  ["circle", "Mei", /^\/circles\/[0-9a-f-]{36}$/],
  ["event", "Mei", /^\/events\/[0-9a-f-]{36}$/],
] as const) {
  test(`discover: moving the pointer over a ${kind} card's link prefetches it (read-only)`, async ({ page }) => {
    const got = await quietDiscover(page, persona);
    const link = await toLink(page, href);
    test.skip(!link && !WRITES, "the target's data has no such card");
    expect(link, `a ${kind} card with a link`).toBeTruthy();
    const path = (await link!.getAttribute("href"))!;
    await settle(page);
    expect(got).toEqual([]);
    await link!.hover();
    await expect.poll(() => got).toContain(path);
    expect(new URL(page.url()).pathname).toBe("/discover");
  });
}

test("discover: keyboard focus on a card's link prefetches it (read-only)", async ({ page }) => {
  const got = await quietDiscover(page, "Mei");
  const { link, path } = await toCircle(page);
  await settle(page);
  expect(got).toEqual([]);
  await page.keyboard.press("Tab"); // from the card's heading
  await expect(link).toBeFocused();
  await expect.poll(() => got).toContain(path);
});

test("discover: touching a card's link prefetches it (read-only)", async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true });
  const page = await context.newPage();
  const got = await quietDiscover(page, "Mei");
  const { link, path } = await toCircle(page);
  await settle(page);
  expect(got).toEqual([]);
  // A finger put down and taken away again, so nothing is opened.
  const box = (await link.boundingBox())!;
  const cdp = await context.newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: box.x + 10, y: box.y + 10 }] });
  await expect.poll(() => got).toContain(path);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
  expect(new URL(page.url()).pathname).toBe("/discover");
  await context.close();
});

test("discover: a card that appears under a still pointer prefetches nothing until the pointer moves (read-only)", async ({ page }) => {
  const got = await quietDiscover(page, "Mei");
  const { link, path } = await toCircle(page);
  const box = (await link.boundingBox())!;
  const [x, y] = [box.x + 10, box.y + box.height / 2];
  await press(page, "Previous");
  await expect(link).toHaveCount(0); // a person's card: no link in its heading
  await page.mouse.move(x, y);
  await press(page, "Next");
  await expect.poll(() => link.evaluate((a) => a.matches(":hover"))).toBe(true);
  await link.dispatchEvent("mousemove"); // no distance: what some browsers send after a layout change
  await settle(page);
  expect(got).toEqual([]);
  await page.mouse.move(x + 3, y);
  await expect.poll(() => got).toContain(path);
});

test("discover: the list's card links still prefetch when they come on screen (read-only)", async ({ page }) => {
  const got = await quietDiscover(page, "Sam");
  await openList(page);
  const link = page.getByRole("link", { name: "Open connection" });
  await expect(page.getByRole("article").first()).toBeVisible();
  test.skip((await link.count()) === 0 && !WRITES, "the target's data has no connected person");
  await expect(link).toHaveCount(1);
  await link.evaluate((a) => a.scrollIntoView({ block: "center" }));
  await expect.poll(() => got).toContain(await link.getAttribute("href"));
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
  await openList(page);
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

// --- PRD v1.3 slice 1: journal, catch-ups and ending a connection (Sam and Lily) ---

const noteBox = (page: Page) => visible(page.getByLabel("What do you want to remember?"));
async function openPair(page: Page, who: string, other: string) {
  await signIn(page, who);
  await page.goto("/connections");
  await page.getByRole("link", { name: other, exact: true }).click();
  await page.waitForURL(/\/connections\/[0-9a-f-]{36}/);
  await expect(noteBox(page)).toBeVisible();
}

test("journal: write, edit, tick, prepare and export; the pair-mate reaches none of it", async ({ page, browser }) => {
  needsWrites();
  const urls: string[] = [];
  page.on("request", (r) => urls.push(r.url()));
  const noStore: string[] = [];
  page.on("response", (r) => {
    if (/\/(journal|notes|items|prep)(\/|$)/.test(new URL(r.url()).pathname) && r.headers()["cache-control"] !== "no-store") noStore.push(r.url());
  });
  await openPair(page, "Sam", "Lily");
  await noteBox(page).fill("Live zebrafinch 中文");
  const [saved] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/notes")),
    page.getByRole("button", { name: "Save note" }).click(),
  ]);
  expect(saved.status()).toBe(201);
  const note = await saved.json();
  const notes = page.getByRole("region", { name: "Your notes" });
  await expect(notes.getByRole("article").first()).toContainText("Live zebrafinch 中文");
  await expect(notes.getByRole("heading", { level: 3 }).first()).not.toContainText("edited");
  await notes.getByRole("button", { name: /^Edit note from/ }).first().click();
  await notes.getByLabel(/^Your note from/).fill("Live zebrafinch, edited");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(notes.getByRole("heading", { level: 3 }).first()).toContainText("edited");
  await page.getByLabel("Add an open item").fill("Send the live sheet");
  await page.getByLabel("Add an open item").press("Enter");
  await page.getByRole("checkbox", { name: "Send the live sheet" }).click();
  await expect(page.getByRole("region", { name: "Open items", exact: true })).toContainText("Send the live sheet · Done");
  await page.getByRole("button", { name: "Prepare for our next meet-up" }).click();
  await expect(page.locator("#prep-card")).toContainText("Live zebrafinch, edited");
  await page.reload();
  await expect(notes).toContainText("Live zebrafinch, edited");

  await page.goto("/connections");
  await expect(page.getByRole("article", { name: "Lily" })).toContainText("1 note");
  for (const format of ["Markdown", "JSON"]) {
    await page.getByRole("button", { name: "Export my journal" }).click();
    await page.getByLabel("I understand").check();
    const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: `Download ${format}` }).click()]);
    const text = readFileSync((await file.path())!, "utf8");
    expect(text).toContain("Live zebrafinch, edited");
    expect(text).not.toContain("example.test");
  }

  const other = await browser.newContext();
  const lily = await other.newPage();
  await openPair(lily, "Lily", "Sam");
  await expect(visible(lily.getByText("Nothing here yet. Two lines after you meet is plenty."))).toBeVisible();
  const path = new URL(saved.url()).pathname;
  const probe = (method: string, url: string) => lily.evaluate(async ([m, u]) => {
    const r = await fetch(u, { method: m, headers: { "content-type": "application/json" }, body: m === "DELETE" ? undefined : JSON.stringify({ text: "x" }) });
    return [r.status, (await r.json()).error?.code];
  }, [method, url]);
  for (const method of ["PUT", "DELETE"]) {
    expect(await probe(method, `${path}/${note.id}`)).toEqual([404, "not_found"]);
    expect(await probe(method, `${path}/00000000-0000-4000-8000-000000000000`)).toEqual([404, "not_found"]);
  }
  await other.close();
  expect(urls.join(" ")).not.toMatch(/zebrafinch|live%20sheet/i);
  expect(noStore).toEqual([]);
});

test("catch-ups: log, refuse the same date, delete; only the author sees them", async ({ page, browser }) => {
  needsWrites();
  await openPair(page, "Sam", "Lily");
  const area = page.getByRole("region", { name: "Catch-ups" });
  const before = await area.getByRole("listitem").count();
  for (const day of ["2026-01-05", "2026-01-06"]) {
    await page.getByRole("button", { name: "Log a catch-up" }).click();
    await area.getByLabel("When did you meet?").fill(day);
    await page.getByRole("button", { name: "Save catch-up" }).click();
    await expect(area.getByLabel("When did you meet?")).toHaveCount(0);
  }
  await page.getByRole("button", { name: "Log a catch-up" }).click();
  await area.getByLabel("When did you meet?").fill("2026-01-05");
  await page.getByRole("button", { name: "Save catch-up" }).click();
  await expect(area).toContainText("You've already logged a catch-up on 5 January. Edit that one instead.");
  await page.getByRole("button", { name: "Cancel" }).click();
  await area.getByRole("button", { name: /^Delete catch-up on 5 January/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete catch-up" }).click();
  await expect(area.getByRole("listitem")).toHaveCount(before + 1);

  const other = await browser.newContext();
  const lily = await other.newPage();
  await openPair(lily, "Lily", "Sam");
  await expect(lily.getByRole("region", { name: "Catch-ups" })).toContainText("Nothing logged yet.");
  await other.close();
});

test("ending a connection: the writer keeps their text, the other side keeps read-only notes", async ({ page, browser }) => {
  needsWrites();
  const other = await browser.newContext();
  const lily = await other.newPage();
  await openPair(lily, "Lily", "Sam");
  await noteBox(lily).fill("Kept by Lily");
  await lily.getByRole("button", { name: "Save note" }).click();
  await expect(lily.getByRole("region", { name: "Your notes" })).toContainText("Kept by Lily");
  await noteBox(lily).fill("Mid-sentence");

  await openPair(page, "Sam", "Lily");
  await page.getByRole("button", { name: "End this connection" }).click();
  const dialog = page.getByRole("dialog", { name: "End your connection with Lily?" });
  await expect(dialog).toContainText(/Your \d+ notes? and \d+ items? about Lily, done ones included, will be deleted\./);
  await dialog.getByRole("button", { name: "End connection" }).click();
  await page.waitForURL(/\/connections$/);
  await expect(page.getByRole("heading", { level: 1, name: "Connections" })).toBeFocused();
  await expect(visible(page.getByRole("link", { name: "Lily", exact: true }))).toHaveCount(0);

  await lily.getByRole("button", { name: "Save note" }).click();
  await expect(lily.getByRole("region", { name: "Your notes" }).getByRole("alert")).toContainText("You're no longer connected with Sam");
  await expect(noteBox(lily)).toHaveValue("Mid-sentence");
  lily.on("dialog", (d) => d.accept().catch(() => {}));
  await lily.goto("/connections");
  const past = lily.getByRole("region", { name: "Past connections" });
  await past.getByRole("button", { name: /^Show notes/ }).click();
  await expect(past).toContainText("Kept by Lily");
  await expect(past.getByRole("link")).toHaveCount(0);
  await past.getByRole("button", { name: "Delete all my notes about Sam" }).click();
  await lily.getByRole("dialog").getByRole("button", { name: "Delete all", exact: true }).click();
  await expect(lily.getByRole("heading", { name: "Past connections" })).toHaveCount(0);
  await other.close();
});

test("UX-070: signed out, the landing page asks the API for nothing but the session, even when the preview is used", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (r) => { const u = new URL(r.url()); if (u.pathname.startsWith("/api/")) calls.push(`${r.method()} ${u.pathname}`); });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Your people are already here." })).toBeVisible();
  const preview = page.getByRole("region", { name: /Like the apps you know/ });
  await preview.getByRole("button", { name: "Ask to connect" }).click();
  await preview.getByRole("button", { name: "Not now" }).click();
  await page.waitForLoadState("networkidle");
  expect(calls).toEqual(["GET /api/session"]);
});
