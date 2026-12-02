import { expect, test, type Page } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { CircleCard, PersonCard } from "../lib/api/types";
import { circleSentences, personSentences } from "../lib/letter";
import { openList, signIn } from "./helpers";

/** Discover "One at a time" (ux.md §12): UX-053 to UX-063, at 375, 768 and 1280. */

const card = (page: Page) => page.getByRole("article");
const h2 = (page: Page) => page.locator("#panel-one h2[data-entry], #panel-one h2[tabindex='-1']");
const source = (page: Page) => page.locator("#panel-one").getByText(/^(From your filters|Suggested by AI · you decide|From the events list)/);
const count = (page: Page) => page.getByText(/^\d+ of \d+$/);
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
const next = (page: Page) => button(page, "Next").click();
const everyone = (page: Page) => button(page, /^See everyone/).click();
const region = (page: Page, name: string) => page.getByRole("region", { name: new RegExp(`^${name} \\d+$`) });
const settle = async (page: Page) => { await page.waitForLoadState("networkidle"); await page.clock.runFor(1500); };
const suggest = async (page: Page) => {
  await button(page, /^Suggest (people|again)/).click();
  await page.clock.runFor(3000);
  await expect(source(page)).toHaveText("Suggested by AI · you decide who to contact");
};
const isPhone = () => test.info().project.name === "phone";
/** Turns one filter chip on or off, through the sheet on phones. */
async function filter(page: Page, chip: string) {
  if (isPhone()) await button(page, /^Filters/).click();
  await button(page, chip).click();
  if (isPhone()) await page.getByRole("dialog").getByRole("button", { name: /^Show \d+ results/ }).click();
}
async function open(page: Page, persona = "Mei", query = "") {
  await signIn(page, persona, `/discover${query}`);
  await settle(page);
}
/** The names of every card, by pressing Next to the end. */
async function walk(page: Page) {
  const seen: string[] = [];
  while (await card(page).count()) {
    seen.push((await card(page).getAttribute("aria-label"))!);
    await next(page);
    if (seen.length > 40) throw new Error("the cards do not end");
  }
  return seen;
}
/** What the browser asks the mock API, recorded inside the page (nothing leaves it). */
const logCalls = (page: Page) => page.addInitScript(() => {
  const calls: string[] = ((window as unknown as { calls: string[] }).calls = []);
  const fetchMock = Request;
  window.Request = class extends fetchMock {
    constructor(input: RequestInfo | URL, init?: RequestInit) {
      super(input, init);
      if (this.url.includes("/api/")) calls.push(`${this.method} ${new URL(this.url).pathname.replace("/api", "")}`);
    }
  };
});
const calls = (page: Page) => page.evaluate(() => (window as unknown as { calls: string[] }).calls.slice());
const storage = (page: Page) => page.evaluate(() => JSON.stringify([
  Object.entries(localStorage), Object.entries(sessionStorage), document.cookie, history.state, location.href,
]));

test("UX-053: opens on One at a time; switching keeps filters and suggestions and asks for nothing", async ({ page }) => {
  await logCalls(page);
  await open(page);
  await expect(page.getByRole("tab", { name: "One at a time" })).toHaveAttribute("aria-selected", "true");
  expect(await calls(page)).toContain("GET /events");
  await filter(page, "Seasoned entrepreneur");
  await settle(page);
  const first = await card(page).getAttribute("aria-label");
  await suggest(page);
  const suggested = await card(page).getAttribute("aria-label");
  const before = await calls(page);

  await openList(page);
  await expect(page.locator("#results-heading + p")).toHaveText("Suggested by AI · you decide who to contact");
  await page.getByRole("tab", { name: "One at a time" }).click();
  await expect(card(page)).toHaveAttribute("aria-label", suggested!);
  await settle(page);
  expect(await calls(page)).toEqual(before);

  await openList(page);
  await button(page, "Back to filter results").click();
  await expect(card(page).first()).toHaveAttribute("aria-label", first!);
  if (!isPhone()) await expect(button(page, "Seasoned entrepreneur")).toHaveAttribute("aria-pressed", "true");
  // Not stored: a reload opens on One at a time again.
  await page.reload();
  await settle(page);
  await expect(page.getByRole("tab", { name: "One at a time" })).toHaveAttribute("aria-selected", "true");
});

test("UX-053: a running Suggest survives switching, and its answer arrives", async ({ page }) => {
  await open(page, "Mei", "?mock_ai=slow");
  await button(page, /^Suggest people/).click();
  await expect(page.getByText("The filters still work while you wait.")).toBeVisible();
  await openList(page);
  await page.clock.fastForward(5500);
  await page.getByRole("tab", { name: "One at a time" }).click();
  await expect(page.getByText("Still looking. This can take up to 15 seconds.")).toBeVisible();
  await page.clock.fastForward(5000);
  await expect(source(page)).toHaveText("Suggested by AI · you decide who to contact");
  await expect(h2(page)).toBeFocused();
});

test("UX-054: the list's order then events by date; after Suggest the suggested come first and nobody is lost", async ({ page }) => {
  await open(page);
  await openList(page);
  const listed = await card(page).evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")!));
  await page.getByRole("tab", { name: "One at a time" }).click();
  const before = await walk(page);
  expect(before).toEqual([...listed, "Founders' Table Open Evening"]);

  await button(page, "Start again").click();
  await suggest(page);
  await openList(page);
  const ai = await card(page).evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")!));
  await page.getByRole("tab", { name: "One at a time" }).click();
  for (const name of ai) {
    await expect(card(page)).toHaveAttribute("aria-label", name);
    await expect(source(page)).toHaveText("Suggested by AI · you decide who to contact");
    await expect(card(page).getByText("Suggested by AI · why:")).toBeVisible();
    await next(page);
  }
  await expect(source(page)).toHaveText("From your filters");
  await expect(card(page).getByText(/Suggested by AI/)).toHaveCount(0);
  await everyone(page);
  await region(page, "People").getByRole("listitem").first().getByRole("button").click();
  const after = await walk(page);
  expect(after.slice(0, ai.length)).toEqual(ai);
  expect([...after].sort()).toEqual([...before].sort());
  expect(after.at(-1)).toBe("Founders' Table Open Evening");
  // Other people, then other circles, each in the list's order.
  expect(after.slice(ai.length, -1)).toEqual(listed.filter((n) => !ai.includes(n)));
});

test("UX-054: several events go by date, and Suggest does not move them", async ({ page }) => {
  await open(page, "Ada (Admin)");
  await page.evaluate(() => {
    const db = JSON.parse(sessionStorage.getItem("pc.mock.db")!);
    for (const e of db.events) if (e.state !== "approved") e.state = "approved";
    db.events.reverse();
    sessionStorage.setItem("pc.mock.db", JSON.stringify(db));
  });
  await page.reload();
  await settle(page);
  await everyone(page);
  const row = () => region(page, "Events").getByRole("listitem").allTextContents();
  const before = await row();
  expect(before.map((t) => t.replace(/^[A-Z]+/, "") && t)).toHaveLength(3);
  expect(before[0]).toContain("Open Evening");
  expect(before[1]).toContain("Pricing Workshop");
  expect(before[2]).toContain("Export Basics");
  await suggest(page);
  expect(await row()).toEqual(before);
});

test("UX-055: every letter shows the list card's fields, and nothing private", async ({ page }) => {
  await open(page, "Sam");
  await openList(page);
  // The fields as the list card words them; "Meets: either" is said as a sentence in the letter.
  const fields = await card(page).evaluateAll((els) => els.map((el) => {
    const text = (sel: string) => [...el.querySelectorAll(sel)].map((n) => n.textContent!.trim());
    const meta = text("h3 + p")[0].split(" · ").filter((t) => t !== "Circle");
    const looking = [...el.querySelectorAll("p")].map((p) => p.textContent!).find((t) => t.startsWith("Looking for: "));
    const meets = [...el.querySelectorAll("p")].map((p) => p.textContent!).find((t) => /^(Meets:|Faith context:)/.test(t));
    const members = [...el.querySelectorAll("p")].map((p) => p.textContent!).find((t) => /^\d+ members?$/.test(t));
    const lead = [...el.querySelectorAll("p.break-words")].map((p) => p.textContent!)[0];
    return {
      name: el.getAttribute("aria-label")!, circle: !looking && text("h3 + p")[0].startsWith("Circle"), lead,
      wanted: [...meta, ...(looking ? looking.slice(13).split(", ") : []), ...text("ul li"), ...(meets?.split(" · ") ?? []), ...(members ? [members] : []),
        ...[...el.querySelectorAll("p span")].map((s) => s.textContent!).filter((t) => /^(Faith-centred|Community)/.test(t))],
    };
  }));
  expect(fields.length).toBeGreaterThan(8);
  expect(fields.map((f) => f.name)).toContain("Grace");
  await page.getByRole("tab", { name: "One at a time" }).click();
  const said: Record<string, RegExp> = {
    "Meets: either": /online or in person/, "Meets: online": /prefer to meet online\./, "Meets: in person": /prefer to meet in person/,
    "Either": /online or in person/, "Open to join": /open to join/, "Facilitator approves": /The facilitator approves each request/,
  };
  for (const f of fields) {
    await expect(card(page)).toHaveAttribute("aria-label", f.name);
    const text = (await card(page).textContent())!;
    if (f.lead) expect(text).toContain(f.lead);
    for (const w of f.wanted) {
      if (said[w]) expect(text, `${f.name}: ${w}`).toMatch(said[w]);
      else expect(text.toLowerCase(), `${f.name}: ${w}`).toContain(w.toLowerCase());
    }
    // Mei keeps her challenges and Lily their faith context Private: matching.
    if (f.name === "Mei") expect(text).not.toMatch(/challenge|cash flow|pricing/i);
    if (f.name === "Lily") expect(text).not.toMatch(/Faith context|Christian/);
    // Time windows are on the API card but not on the list card, and contact details are on neither.
    expect(text).not.toMatch(/weekday|weekend|@example\.test|WhatsApp/i);
    expect(text).not.toMatch(/\b(he|she|his|her|him)\b/i);
    await next(page);
  }
});

test("UX-055: a person with nothing filled in gets a short letter with no empty sentence", async ({ page }) => {
  await open(page, "Sam");
  await page.evaluate(() => {
    const db = JSON.parse(sessionStorage.getItem("pc.mock.db")!);
    const u = Object.values<{ display_name: string; fields: object; stage: string }>(db.users).find((x) => x.display_name === "Olivia")!;
    u.fields = {};
    u.stage = "aspiring";
    sessionStorage.setItem("pc.mock.db", JSON.stringify(db));
  });
  await page.reload();
  await settle(page);
  await everyone(page);
  await button(page, "Olivia").click();
  expect(await card(page).getByRole("paragraph").allTextContents()).toEqual(["Olivia is thinking of starting."]);
});

test("UX-055: blocked and unlisted people never appear; blocking takes the person out at once", async ({ page }) => {
  await open(page);
  expect(await walk(page)).not.toEqual(expect.arrayContaining(["Ken"]));
  await everyone(page);
  for (const name of ["Ken", "Nina", "Tom", "Chris", "Ada"]) await expect(region(page, "People").getByText(name)).toHaveCount(0);

  await region(page, "People").getByRole("button", { name: "Felix" }).click();
  const total = Number((await count(page).textContent())!.split(" of ")[1]);
  const followers = await region(page, "People").getByRole("button").allTextContents();
  const after = followers[followers.findIndex((t) => t.includes("Felix")) + 1].replace(/^[A-Z]{1,2}(?=[A-Z][a-z])/, "");
  await button(page, "More options for Felix").click();
  await button(page, "Block Felix").click();
  await page.getByRole("dialog", { name: "Block Felix?" }).getByRole("button", { name: "Block Felix" }).click();
  await expect(h2(page)).toHaveText(`Meet ${after}`);
  await expect(h2(page)).toBeFocused();
  await expect(count(page)).toHaveText(new RegExp(` of ${total - 1}$`));
  await expect(region(page, "People").getByText("Felix")).toHaveCount(0);
  await openList(page);
  await expect(page.getByRole("article", { name: "Felix" })).toHaveCount(0);
});

test("UX-055: a blocked person is out even when the list cannot reload", async ({ page }) => {
  await open(page);
  await everyone(page);
  await page.evaluate(() => sessionStorage.setItem("pc.mock.scenario", JSON.stringify({ ai: "ok", failWrites: 9, failOn: "GET /discover" })));
  await button(page, "More options for Olivia").click();
  await button(page, "Block Olivia").click();
  await page.getByRole("dialog", { name: "Block Olivia?" }).getByRole("button", { name: "Block Olivia" }).click();
  await expect(page.getByText("We couldn't load people and circles.")).toBeVisible();
  await expect(region(page, "People").getByText("Olivia")).toHaveCount(0);
  await expect(count(page)).toHaveText("1 of 10");
});

test("UX-056: Not now sends nothing and stores nothing, and a reload shows the card again", async ({ page }) => {
  const requests: string[] = [];
  await logCalls(page);
  await open(page);
  page.on("request", (r) => { if (!/\.(webp|js|css|woff2)|_next|__next/.test(r.url())) requests.push(r.url()); });
  const first = (await card(page).getAttribute("aria-label"))!;
  const before = { calls: await calls(page), storage: await storage(page) };
  await button(page, "Not now").click();
  await expect(card(page)).not.toHaveAttribute("aria-label", first);
  await expect(count(page)).toHaveText("1 of 10");
  await everyone(page);
  await expect(region(page, "People").getByRole("button", { name: first })).toContainText("Not now");
  await settle(page);
  expect(await calls(page)).toEqual(before.calls);
  expect(await storage(page)).toBe(before.storage);
  expect(requests).toEqual([]);
  await page.reload();
  await settle(page);
  await expect(card(page)).toHaveAttribute("aria-label", first);
  await expect(count(page)).toHaveText("1 of 11");
});

test("UX-056: leaving Discover forgets Not now; it changes no suggestion", async ({ page }) => {
  await open(page);
  await suggest(page);
  await openList(page);
  const ai = await card(page).evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
  await page.getByRole("tab", { name: "One at a time" }).click();
  await button(page, "Not now").click();
  await button(page, /^Suggest again/).click();
  await page.clock.runFor(3000);
  await settle(page);
  await openList(page);
  expect(await card(page).evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")))).toEqual(ai);
  // A client-side visit elsewhere and back: Next.js may keep the screen mounted.
  await page.getByRole("navigation").getByRole("link", { name: "Circles" }).first().click();
  await page.waitForURL(/\/circles/);
  await page.clock.runFor(1000);
  await page.getByRole("navigation").getByRole("link", { name: "Discover" }).first().click();
  await page.waitForURL(/\/discover/);
  await page.clock.runFor(1000);
  const main = page.locator("main");
  await expect(main.getByRole("tab", { name: "One at a time" }).filter({ visible: true })).toHaveAttribute("aria-selected", "true");
  await expect(main.getByText(/^\d+ of 11$/).filter({ visible: true })).toBeVisible();
});

test("UX-057: the cards end; Start again, Bring back and Back to the list work", async ({ page }) => {
  await open(page);
  const first = (await card(page).getAttribute("aria-label"))!;
  await expect(button(page, "Previous")).toBeDisabled();
  await button(page, "Not now").click();
  const second = (await card(page).getAttribute("aria-label"))!;
  await button(page, "Not now").click();
  const third = (await card(page).getAttribute("aria-label"))!;
  const rest = await walk(page);
  expect(rest).not.toContain(first);
  expect(rest).not.toContain(second);

  const end = page.getByRole("heading", { name: "That's everyone for now." });
  await expect(end).toBeFocused();
  for (const name of ["Next", "Not now"]) await expect(button(page, name)).toHaveCount(0);
  await button(page, "Previous").click();
  await expect(card(page)).toHaveAttribute("aria-label", rest.at(-1)!);
  await next(page);
  await button(page, "Start again").click();
  await expect(card(page)).toHaveAttribute("aria-label", third);
  await everyone(page);
  await button(page, "Founders' Table Open Evening").click();
  await next(page);
  await button(page, "Bring back 2 you set aside").click();
  await expect(card(page)).toHaveAttribute("aria-label", first);
  await expect(count(page)).toHaveText("1 of 11");
  await expect(h2(page)).toBeFocused();

  await button(page, "Founders' Table Open Evening").click();
  await next(page);
  await expect(button(page, /^Bring back/)).toHaveCount(0);
  await button(page, "Back to the list").click();
  await expect(page.getByRole("heading", { name: "People and circles" })).toBeFocused();
});

test("UX-057: with every card set aside, the end offers to bring them back", async ({ page }) => {
  await open(page);
  for (let i = 0; i < 11; i++) await button(page, "Not now").click();
  await expect(page.getByRole("heading", { name: "That's everyone for now." })).toBeFocused();
  await expect(button(page, "Start again")).toHaveCount(0);
  await button(page, "Bring back 11 you set aside").click();
  await expect(count(page)).toHaveText("1 of 11");
});

test("UX-058: each explanation opens and closes by keyboard and by touch", async ({ browser, baseURL }, info) => {
  const context = await browser.newContext({ baseURL, hasTouch: true, viewport: info.project.use.viewport });
  const page = await context.newPage();
  await open(page);
  const toggle = button(page, /^See everyone \(11\)$/);
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.tap();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  for (const [row, text] of [
    ["people", "One to one. Ask to connect; nothing is shared until you both agree."],
    ["circles", "Small groups that keep meeting. Join or ask to join."],
    ["events", "Gatherings the admin has approved. Registering isn't a booking."],
  ]) {
    const about = button(page, `About ${row}`);
    const panel = page.getByText(text);
    await expect(about).toHaveAttribute("aria-expanded", "false");
    await expect(panel).toBeHidden();
    await about.tap();
    await expect(panel).toBeVisible();
    expect(await panel.getAttribute("id")).toBe(await about.getAttribute("aria-controls"));
    await about.press("Enter");
    await expect(panel).toBeHidden();
    await about.press("Space");
    await expect(about).toHaveAttribute("aria-expanded", "true");
  }
  await expect(page.getByText("Filters don't apply to events.")).toBeVisible();
  await context.close();
});

test("rows: counts, the current chip, and Show hides a row and its cards", async ({ page }) => {
  await open(page);
  await everyone(page);
  for (const [name, n] of [["People", 7], ["Circles", 3], ["Events", 1]] as const) {
    await expect(region(page, name)).toBeVisible();
    await expect(region(page, name).getByRole("listitem")).toHaveCount(n);
  }
  const sam = region(page, "People").getByRole("button", { name: "Sam" });
  await sam.click();
  await expect(sam).toHaveAttribute("aria-current", "true");
  await expect(page.locator("[aria-current=true]")).toHaveCount(1);
  await expect(h2(page)).toBeFocused();
  // A chip set aside says so in words, and choosing it brings it back.
  await button(page, "Not now").click();
  const aside = region(page, "People").getByRole("button", { name: "Sam" });
  await expect(aside).toContainText("· Not now");
  await aside.click();
  await expect(card(page)).toHaveAttribute("aria-label", "Sam");
  await expect(aside).not.toContainText("Not now");
  await filter(page, "People");
  await expect(region(page, "People")).toHaveCount(0);
  await expect(card(page)).not.toHaveAttribute("aria-label", "Sam");
  await expect(count(page)).toHaveText("1 of 4");
});

test.describe("UX-059: states", () => {
  test("loading shows one labelled skeleton", async ({ page }) => {
    await signIn(page, "Mei");
    await page.clock.pauseAt(new Date("2026-11-17T12:00:00+08:00"));
    await page.reload();
    // The mock answers after 120 ms of page time, which is stopped; step until the list is asked for.
    const skeleton = page.getByRole("status", { name: "Loading people and circles" });
    for (let i = 0; i < 30 && !(await skeleton.isVisible()); i++) { await page.clock.runFor(20); await page.waitForTimeout(20); }
    await expect(skeleton).toBeVisible();
    expect(await skeleton.locator("> div").count()).toBe(1);
  });

  test("no match: says so, clears, and the events still follow", async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      const db = JSON.parse(sessionStorage.getItem("pc.mock.db")!);
      db.circles = [];
      sessionStorage.setItem("pc.mock.db", JSON.stringify(db));
    });
    await page.reload();
    await settle(page);
    await filter(page, "Seasoned entrepreneur");
    await settle(page);
    // No seasoned person is around the New Territories.
    if (isPhone()) await button(page, /^Filters/).click();
    await page.getByLabel("Area", { exact: true }).selectOption("new_territories");
    if (isPhone()) await page.getByRole("dialog").getByRole("button", { name: /^Show \d+ results/ }).click();
    await settle(page);
    await expect(page.getByRole("heading", { name: "No one matches all these filters yet" })).toBeVisible();
    await expect(source(page)).toHaveText("From the events list · not from AI");
    await expect(count(page)).toHaveText("1 of 1");
    await page.locator("main").getByRole("button", { name: "Clear all filters" }).filter({ visible: true }).last().click();
    await settle(page);
    await expect(source(page)).toHaveText("From your filters");
  });

  test("nothing at all: says so, with the way to the list", async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      const db = JSON.parse(sessionStorage.getItem("pc.mock.db")!);
      db.circles = [];
      db.events = [];
      for (const u of Object.values<{ listed: boolean }>(db.users)) u.listed = false;
      sessionStorage.setItem("pc.mock.db", JSON.stringify(db));
    });
    await page.reload();
    await settle(page);
    await expect(page.getByRole("heading", { name: "No one is listed yet" })).toBeVisible();
    await expect(card(page)).toHaveCount(0);
    await button(page, "Back to the list").click();
    await expect(page.getByRole("heading", { name: "People and circles" })).toBeFocused();
  });

  test("both kinds hidden: says why, and shows them again", async ({ page }) => {
    await open(page);
    await filter(page, "People");
    await filter(page, "Circles");
    await expect(page.getByRole("heading", { name: "Nothing to show with these choices" })).toBeVisible();
    await button(page, "Show people and circles").click();
    await expect(count(page)).toHaveText("1 of 11");
  });

  test("people and circles fail: banner in place of the card, events still work, Try again recovers", async ({ page }) => {
    await open(page, "Mei", "?mock_fail=1&mock_fail_on=GET%20%2Fdiscover");
    // Development renders twice, so the first read may be the aborted one: ask until it fails once.
    await expect(page.getByText("We couldn't load people and circles.").or(card(page)).first()).toBeVisible();
    await page.evaluate(() => sessionStorage.setItem("pc.mock.scenario", JSON.stringify({ ai: "ok", failWrites: 9, failOn: "GET /discover" })));
    await page.goto("/discover");
    await settle(page);
    await expect(page.getByText("We couldn't load people and circles.")).toBeVisible();
    await expect(source(page)).toHaveText("From the events list · not from AI");
    await page.evaluate(() => sessionStorage.setItem("pc.mock.scenario", JSON.stringify({ ai: "ok", failWrites: 0 })));
    await button(page, "Try again").click();
    await settle(page);
    await expect(source(page)).toHaveText("From your filters");
  });

  test("events fail: only the Events row says so", async ({ page }) => {
    await open(page);
    await page.evaluate(() => sessionStorage.setItem("pc.mock.scenario", JSON.stringify({ ai: "ok", failWrites: 9, failOn: "GET /events" })));
    await page.goto("/discover");
    await settle(page);
    await expect(count(page)).toHaveText("1 of 10");
    await expect(page.getByText("We couldn't load events.")).toBeHidden();
    await everyone(page);
    await expect(region(page, "Events").getByText("We couldn't load events.")).toBeVisible();
    await page.evaluate(() => sessionStorage.setItem("pc.mock.scenario", JSON.stringify({ ai: "ok", failWrites: 0 })));
    await region(page, "Events").getByRole("button", { name: "Try again" }).click();
    await settle(page);
    await expect(count(page)).toHaveText("1 of 11");
  });

  test("Suggest running: the card stays usable, and Cancel changes nothing", async ({ page }) => {
    await open(page, "Mei", "?mock_ai=slow");
    await next(page);
    await button(page, /^Suggest people/).click();
    const here = await card(page).getAttribute("aria-label");
    await next(page);
    await expect(card(page)).not.toHaveAttribute("aria-label", here!);
    const moved = await card(page).getAttribute("aria-label");
    await page.getByRole("button", { name: "Cancel", exact: true }).filter({ visible: true }).click();
    await expect(page.getByText("Finding people for you…")).toBeHidden();
    await expect(card(page)).toHaveAttribute("aria-label", moved!);
    await expect(source(page)).toHaveText("From your filters");
  });

  test("suggestions ready: back to the first suggested card, announced", async ({ page }) => {
    await open(page);
    await next(page);
    await next(page);
    await suggest(page);
    await expect(count(page)).toHaveText("1 of 11");
    await expect(h2(page)).toBeFocused();
    await expect(page.locator("main p[aria-live=polite]")).toHaveText(/^Suggestions ready: \d+ shown\.$/);
  });

  test("suggestions ready while a report is being written: the card and the text stay", async ({ page }) => {
    await open(page, "Mei", "?mock_ai=slow");
    // Not the first one suggested, so staying is a choice.
    const here = (await card(page).getAttribute("aria-label"))!;
    expect(here).toBe("Olivia");
    await button(page, /^Suggest people/).click();
    await button(page, `More options for ${here}`).click();
    await button(page, `Report ${here} to the admin`).click();
    await page.getByLabel("What happened?").fill("Half a sentence");
    await page.clock.runFor(500); // the mock's request has begun its wait
    await page.clock.fastForward(10_000);
    await expect(page.getByText("Suggested by AI · you decide who to contact")).toBeAttached();
    await expect(page.getByLabel("What happened?")).toHaveValue("Half a sentence");
    await expect(page.locator("article")).toHaveAttribute("aria-label", here);
  });

  for (const [mode, text] of [
    ["ai_unavailable", "Suggestions are unavailable right now."], ["ai_budget_exhausted", "Suggestions are switched off."],
    ["ai_timeout", "Suggestions didn't work this time."], ["no_candidates", "No suggestions yet."], ["rate_limited", "That's the limit for this hour."],
  ]) {
    test(`${mode}: the text of §5, and browsing works`, async ({ page }) => {
      await open(page, "Mei", `?mock_ai=${mode}`);
      await button(page, /^Suggest people/).click();
      await page.clock.runFor(5000);
      const shown = mode === "rate_limited" && isPhone() ? page.locator("#suggest-reason") : page.getByText(text, { exact: true });
      await expect(shown).toBeVisible();
      await expect(source(page)).toHaveText("From your filters");
      expect(await walk(page)).toHaveLength(11);
    });
  }

  test("action fails: the card says so and retrying works; the new state stays in both views", async ({ page }) => {
    await open(page);
    await everyone(page);
    await button(page, "Felix").click();
    await page.evaluate(() => sessionStorage.setItem("pc.mock.scenario", JSON.stringify({ ai: "ok", failWrites: 1, failOn: "POST /requests" })));
    await card(page).getByRole("button", { name: "Ask to connect" }).click();
    await expect(card(page).getByText("That didn't go through.")).toBeVisible();
    await expect(card(page).getByText(/Nothing was sent\./)).toBeVisible();
    await card(page).getByRole("button", { name: "Ask to connect" }).click();
    await expect(card(page).getByText("Requested")).toBeVisible();
    await next(page);
    await button(page, "Previous").click();
    await expect(card(page).getByText("Requested")).toBeVisible();
    await button(page, "Filipino Founders in Hong Kong").click();
    await card(page).getByRole("button", { name: "Join circle" }).click();
    await expect(card(page).getByText("Member", { exact: true })).toBeVisible();
    await openList(page);
    await expect(page.getByRole("article", { name: "Felix" }).getByText("Requested")).toBeVisible();
    await expect(page.getByRole("article", { name: "Filipino Founders in Hong Kong" }).getByText("Member", { exact: true })).toBeVisible();
    await page.getByRole("article", { name: "Felix" }).getByRole("button", { name: "Withdraw" }).click();
    await page.getByRole("tab", { name: "One at a time" }).click();
    await everyone(page); // the rows start closed again
    await button(page, "Felix").click();
    await expect(card(page).getByRole("button", { name: "Ask to connect" })).toBeVisible();
  });
});

/** CI and many phones have wider letters than a Mac; "wide" finds what only they would. */
async function wideFont(page: Page) {
  await page.addStyleTag({ content: 'html { font-family: Verdana, "DejaVu Sans", sans-serif !important }' });
}

for (const font of ["system", "wide"]) test(`UX-060: keyboard only: switch, move, set aside, bring back, ask to connect (${font} font)`, async ({ page }) => {
  await open(page);
  if (font === "wide") await wideFont(page);
  const tabTo = async (name: string | RegExp) => {
    const target = button(page, name);
    for (let i = 0; i < 90; i++) {
      await page.keyboard.press("Tab");
      if (await target.count() && await target.first().evaluate((el) => el === document.activeElement)) {
        // Never under the fixed bars on phones and tablets.
        const hidden = await target.first().evaluate((el) => {
          const b = el.getBoundingClientRect();
          return [b.y + 2, b.y + b.height / 2, b.bottom - 2].some((y) => {
            const top = document.elementFromPoint(b.x + b.width / 2, y);
            return !(top && (el.contains(top) || top.contains(el)));
          });
        });
        expect(hidden, `${name} is covered when focused`).toBe(false);
        return;
      }
    }
    throw new Error(`could not reach ${name} with Tab`);
  };
  // Switch, with the existing tab keys.
  await page.getByRole("tab", { name: "One at a time" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "List" })).toBeFocused();
  await expect(card(page).nth(3)).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("tab", { name: "One at a time" })).toBeFocused();

  const name = () => card(page).getAttribute("aria-label");
  const live = page.locator("main p[aria-live=polite]");
  const first = await name();
  await tabTo("Next"); await page.keyboard.press("Enter");
  await expect(h2(page)).toBeFocused();
  await expect(live).toHaveText(`${await name()}, 2 of 11`);
  await tabTo("Previous"); await page.keyboard.press("Space");
  await expect(h2(page)).toBeFocused();
  expect(await name()).toBe(first);
  await tabTo("Not now"); await page.keyboard.press("Enter");
  await expect(h2(page)).toBeFocused();
  await expect(live).toHaveText(`${await name()}, 1 of 10`);
  await tabTo(/^See everyone/); await page.keyboard.press("Enter");
  await tabTo(new RegExp(`^${first}.*Not now$`)); await page.keyboard.press("Enter");
  await expect(h2(page)).toBeFocused();
  expect(await name()).toBe(first);
  await tabTo("Ask to connect"); await page.keyboard.press("Enter");
  await expect(card(page).getByText("Requested")).toBeVisible();
  await expect(h2(page)).toBeFocused();
  // Arrow keys do nothing away from the switch.
  await page.keyboard.press("ArrowRight");
  expect(await name()).toBe(first);
});

test("UX-061: no horizontal scroll, one accent fill, 44 px controls, and the lead on a phone's first screen", async ({ page }) => {
  await open(page);
  const check = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    const accents = await page.locator("main button:visible, main a:visible").evaluateAll(
      (els) => els.filter((el) => getComputedStyle(el).backgroundColor === "rgb(194, 65, 12)").length);
    expect(accents).toBeLessThanOrEqual(1);
  };
  await check();
  if (isPhone()) {
    const bar = (await button(page, /^Suggest people/).locator("xpath=../..").boundingBox())!;
    for (const el of [card(page).locator("img"), h2(page), card(page).getByText("Runs a cafe and hosts founder mornings.")]) {
      const box = (await el.boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(bar.y);
    }
  }
  for (const name of ["Previous", "Not now", "Next"]) expect((await button(page, name).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const width = (await card(page).boundingBox())!.width;
  expect(width).toBeLessThanOrEqual(42 * 16);
  await suggest(page);
  await everyone(page);
  for (const name of ["About people", "About circles", "About events"]) await button(page, name).click();
  await check();
  const rows = region(page, "People").getByRole("list");
  const wraps = await rows.evaluate((el) => getComputedStyle(el).flexWrap);
  expect(wraps).toBe(isPhone() ? "nowrap" : "wrap");
  for (const name of ["Filipino Founders in Hong Kong", "Founders' Table Open Evening"]) {
    await button(page, name).click();
    await check();
  }
  await next(page);
  await check();
});

test("UX-063: an avatar only for someone who has one, otherwise initials; the alt text is empty", async ({ page }) => {
  await open(page, "Sam");
  await page.evaluate(() => {
    const db = JSON.parse(sessionStorage.getItem("pc.mock.db")!);
    const people = Object.values<{ display_name: string; avatar: number | null; stage: string }>(db.users);
    people.find((u) => u.display_name === "Olivia")!.avatar = null;
    people.find((u) => u.display_name === "Felix")!.avatar = 77; // not in the gallery
    // Only the stored number is read: a new name, or another person's stage, moves nothing.
    const dee = people.find((u) => u.display_name === "Dee")!;
    dee.display_name = "Zoe";
    dee.stage = "seasoned";
    sessionStorage.setItem("pc.mock.db", JSON.stringify(db));
  });
  await page.reload();
  await settle(page);
  await everyone(page);
  for (const [name, letters] of [["Olivia", "O"], ["Felix", "F"]]) {
    await button(page, name).click();
    await expect(card(page).locator("img")).toHaveCount(0);
    const cover = card(page).locator("[data-cover]");
    await expect(cover).toHaveAttribute("aria-hidden", "true");
    await expect(cover).toHaveText(letters);
    await expect(region(page, "People").getByRole("button", { name }).locator("img")).toHaveCount(0);
  }
  for (const [name, file] of [["Zoe", "21"], ["Grace", "06"], ["Lily", "08"]]) {
    await button(page, name).click();
    const img = card(page).locator("img");
    await expect(img).toHaveAttribute("alt", "");
    await expect(img).toHaveAttribute("src", new RegExp(`/avatars/${file}\\.webp$`));
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBe(192);
    await expect(region(page, "People").getByRole("button", { name }).locator("img")).toHaveAttribute("alt", "");
  }
  await expect(page.getByText("Avatars are AI-generated illustrations.")).toHaveCount(1);
  // A missing file falls back to initials instead of a broken image.
  await page.route("**/avatars/22.webp", (r) => r.abort());
  for (const name of ["Founders' Table", "Founders' Table Open Evening"]) {
    await button(page, name).click();
    await expect(card(page).locator("img")).toHaveCount(0);
  }
  // The list and its cards are unchanged: no pictures there yet (UX-062).
  await openList(page);
  await expect(page.locator("main img")).toHaveCount(0);
});

test("UX-063: a picture that fails to load falls back to initials", async ({ page }) => {
  await page.route("**/avatars/*.webp", (r) => r.abort());
  await open(page);
  await expect(card(page).locator("[data-cover]")).toHaveText("O");
  await expect(card(page).locator("img")).toHaveCount(0);
});

test("UX-063: every number in the gallery has its file, and no original is shipped", () => {
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 21, 22, 23, 24]) {
    expect(existsSync(join(__dirname, `../public/avatars/${String(n).padStart(2, "0")}.webp`)), `avatar ${n}`).toBe(true);
  }
});

// --- Added by @qa.eng, 2026-11-30 ---

test("UX-055: the letter's sentences hold the fields they are given and nothing else, for every vocabulary value", () => {
  // Read from the API contract, so a new value is covered the day it is added.
  const schemas = JSON.parse(readFileSync(join(__dirname, "../../backend/openapi.json"), "utf8")).components.schemas;
  const values = (name: string): string[] => schemas[name].enum;
  const label = (v: string | null | undefined) => (v ? `${v.charAt(0).toUpperCase()}${v.slice(1)}`.replaceAll("_", " ") : "");
  const base = { id: "x", display_name: "Robin", relationship: { status: "none" } } as unknown as PersonCard;
  const tidy = (sentences: string[], what: string) => {
    for (const s of sentences) {
      expect(s, what).not.toMatch(/undefined|null|NaN|  | ,|\.\.|, ?\.|_/);
      expect(s, what).toMatch(/^[A-Z].*\.$/);
      expect(s, what).not.toMatch(/\b(he|she|his|her|him)\b/i);
    }
  };
  for (const stage of values("Stage")) {
    const only = personSentences({ ...base, stage } as PersonCard, label);
    tidy(only, stage);
    expect(only).toHaveLength(1); // nothing filled in: no empty sentence
  }
  const fields: [keyof PersonCard, string, boolean][] = [
    ["looking_for", "LookingFor", true], ["interests", "Interest", true], ["challenges", "Challenge", true],
    ["industry", "Industry", false], ["area", "Area", false], ["meeting_mode", "MeetingMode", false],
  ];
  for (const [field, vocabulary, list] of fields) {
    const bare = personSentences({ ...base, stage: "new" } as PersonCard, label).join(" ");
    for (const v of values(vocabulary)) {
      const said = personSentences({ ...base, stage: "new", [field]: list ? [v] : v } as PersonCard, label);
      tidy(said, `${field} ${v}`);
      expect(said.join(" ").toLowerCase(), `${field} ${v}`).toContain(v === "either" ? "online or in person" : label(v).toLowerCase());
      expect(said.join(" ").length).toBeGreaterThan(bare.length);
    }
  }
  // What the letter must not take from the card, even when the API sends it.
  const loud = { ...base, stage: "new", time_windows: ["weekend"], avatar: 7, faith_context: "Secret", relationship: { status: "connected" } } as PersonCard;
  expect(personSentences(loud, label)).toEqual(["Robin is a new."]);
  for (const policy of values("AdmissionPolicy")) {
    for (const mode of [null, ...values("MeetingMode")]) {
      for (const area of [null, ...values("Area")]) {
        for (const extra of [{}, { tags: ["pricing"], member_count: 1 }, { tags: ["pricing", "sales"], member_count: 0 }]) {
          const c = { id: "c", name: "Circle", purpose: "p", admission_policy: policy, meeting_mode: mode, area, ...extra } as CircleCard;
          tidy(circleSentences(c, label), JSON.stringify(c));
        }
      }
    }
  }
});

test("UX-054, AC-042: the Events row has only approved events that have not ended", async ({ page }) => {
  await open(page, "Olivia");
  await page.evaluate(() => {
    const db = JSON.parse(sessionStorage.getItem("pc.mock.db")!);
    const shape = db.events.find((e: { title: string }) => e.title === "Founders' Table Open Evening");
    const at = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
    ["draft", "submitted", "rejected", "cancelled"].forEach((state, i) =>
      db.events.unshift({ ...shape, id: `00000000-0000-4000-8003-00000000010${i}`, title: `Hidden ${state}`, state }));
    db.events.push({ ...shape, id: "00000000-0000-4000-8003-000000000110", title: "Hidden ended", starts_at: at(-4), ends_at: at(-2) });
    db.events.push({ ...shape, id: "00000000-0000-4000-8003-000000000111", title: "On now", starts_at: at(-1), ends_at: at(1) });
    sessionStorage.setItem("pc.mock.db", JSON.stringify(db));
  });
  await page.reload();
  await settle(page);
  const seen = await walk(page);
  expect(seen.filter((n) => n.startsWith("Hidden"))).toEqual([]);
  expect(seen.slice(-2)).toEqual(["On now", "Founders' Table Open Evening"]);
});

test("UX-056, CR-031: nothing in any browser store or beacon, and signing out forgets it", async ({ page }) => {
  await page.addInitScript(() => {
    const sent: string[] = ((window as unknown as { sent: string[] }).sent = []);
    navigator.sendBeacon = (url) => { sent.push(String(url)); return true; };
  });
  await open(page);
  const first = (await card(page).getAttribute("aria-label"))!;
  const device = () => page.evaluate(async () => JSON.stringify([
    await indexedDB.databases(), await caches.keys(), (await navigator.serviceWorker?.getRegistrations())?.length ?? 0, window.name,
    (window as unknown as { sent: string[] }).sent,
  ]));
  const before = await device();
  for (let i = 0; i < 3; i++) await button(page, "Not now").click();
  await settle(page);
  expect(await device()).toBe(before);

  // Same tab, no reload: from another screen, then back in, as the same person and as someone else.
  for (const who of ["Mei", "Sam"]) {
    await page.getByRole("navigation").getByRole("link", { name: "Profile" }).first().click();
    await page.waitForURL(/profile/);
    await page.clock.runFor(1000);
    await page.getByRole("main").getByRole("button", { name: "Sign out" }).filter({ visible: true }).click();
    await page.clock.runFor(1500);
    await page.waitForURL(/login/);
    await expect(page.locator("article")).toHaveCount(0);
    await page.clock.runFor(1500);
    await page.getByRole("button", { name: `Continue as ${who}`, exact: true }).filter({ visible: true }).click();
    await page.clock.runFor(100);
    await page.waitForURL(/discover/);
    await page.clock.runFor(2500);
    const shown = page.locator("main").getByRole("article").filter({ visible: true });
    await expect(shown).toHaveCount(1);
    await expect(page.getByText(/^1 of \d+$/).filter({ visible: true })).toBeVisible();
    if (who === "Mei") await expect(shown).toHaveAttribute("aria-label", first);
    if (who === "Mei") await page.getByRole("button", { name: "Not now", exact: true }).filter({ visible: true }).click();
    else await expect(page.getByText("· Not now")).toHaveCount(0);
  }
});

for (const font of ["system", "wide"]) test(`UX-061: at 320 px, with a long name, summary and title, nothing scrolls sideways (${font} font)`, async ({ page }) => {
  test.skip(!isPhone(), "one narrow width");
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, "Sam");
  const long = "Wolfeschlegelsteinhausenbergerdorff Maximiliana";
  await page.evaluate((name) => {
    const db = JSON.parse(sessionStorage.getItem("pc.mock.db")!);
    const u = Object.values<{ display_name: string; fields: { summary?: string } }>(db.users).find((x) => x.display_name === "Olivia")!;
    u.display_name = name;
    u.fields.summary = "x".repeat(200);
    for (const e of db.events) e.title = "y".repeat(120);
    sessionStorage.setItem("pc.mock.db", JSON.stringify(db));
  }, long);
  await page.reload();
  await settle(page);
  if (font === "wide") await wideFont(page);
  await everyone(page);
  for (const name of [long, "y".repeat(120), "Founders' Table"]) {
    await button(page, name).first().click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), name).toBeLessThanOrEqual(0);
  }
});

test("§12.2: changing a filter goes back to the first card, and the choice of view is not stored", async ({ page }) => {
  await open(page);
  const before = await storage(page);
  await openList(page);
  await page.getByRole("tab", { name: "One at a time" }).click();
  expect(await storage(page)).toBe(before);
  await everyone(page);
  await button(page, "Founders' Table Open Evening").click(); // no filter takes it away, so staying would be possible
  await expect(count(page)).not.toHaveText(/^1 of /);
  await filter(page, "Seasoned entrepreneur");
  await settle(page);
  await expect(button(page, "Founders' Table Open Evening")).toBeVisible();
  await expect(count(page)).toHaveText(/^1 of /);
});

test("UX-055: blocking a suggested person takes them out of the suggestions in both views", async ({ page }) => {
  await open(page);
  await suggest(page);
  const name = (await card(page).getAttribute("aria-label"))!;
  await button(page, `More options for ${name}`).click();
  await button(page, `Block ${name}`).click();
  await page.getByRole("dialog", { name: `Block ${name}?` }).getByRole("button", { name: `Block ${name}` }).click();
  await settle(page);
  expect(await walk(page)).not.toContain(name);
  await openList(page);
  await expect(page.locator("#results-heading + p")).toHaveText("Suggested by AI · you decide who to contact");
  await expect(page.getByRole("article", { name })).toHaveCount(0);
});

test("§12.3: the event card links to its page and has no action of its own", async ({ page }) => {
  await open(page);
  await everyone(page);
  await button(page, "Founders' Table Open Evening").click();
  await expect(card(page).getByRole("link", { name: "See event" })).toHaveAttribute("href", /^\/events\/[0-9a-f-]+$/);
  await expect(card(page).getByRole("button")).toHaveCount(0);
});

// Open defects (qa.md §9). `test.fail` turns red when one is fixed: then make it a plain test.

test("QA-008: a request that fails after moving on is still reported", async ({ page }) => {
  test.fail();
  await open(page);
  await page.clock.pauseAt(new Date("2026-11-17T10:30:00+08:00")); // the mock's answer waits
  await page.evaluate(() => sessionStorage.setItem("pc.mock.scenario", JSON.stringify({ ai: "ok", failWrites: 1, failOn: "POST /requests" })));
  await card(page).getByRole("button", { name: "Ask to connect" }).click();
  await next(page);
  await page.clock.runFor(2000);
  const said = page.getByText(/didn't go through|Nothing was sent/);
  if (!(await said.count())) await button(page, "Previous").click();
  await expect(said.first()).toBeVisible({ timeout: 2000 });
});

test("QA-009: a state the server has changed replaces the one set on this card", async ({ page }) => {
  test.fail();
  await open(page);
  await everyone(page);
  await button(page, "Felix").click();
  await card(page).getByRole("button", { name: "Ask to connect" }).click();
  await expect(card(page).getByText("Requested")).toBeVisible();
  await page.evaluate(() => { // Felix accepts
    const db = JSON.parse(sessionStorage.getItem("pc.mock.db")!);
    const r = db.requests.at(-1);
    r.status = "accepted";
    db.connections.push({ ...db.connections[0], id: "00000000-0000-4000-8006-000000000099", a: r.sender, b: r.recipient, shares: [], catch_ups: [] });
    sessionStorage.setItem("pc.mock.db", JSON.stringify(db));
  });
  await filter(page, "Seasoned entrepreneur"); // asks the server again
  await settle(page);
  await button(page, "Felix").click();
  await expect(card(page).getByText("Connected", { exact: true })).toBeVisible({ timeout: 2000 });
});

test("QA-010: a blocked person stays out after leaving and coming back while the list cannot reload", async ({ page }) => {
  test.fail();
  await open(page);
  await page.evaluate(() => sessionStorage.setItem("pc.mock.scenario", JSON.stringify({ ai: "ok", failWrites: 99, failOn: "GET /discover" })));
  await button(page, "More options for Olivia").click();
  await button(page, "Block Olivia").click();
  await page.getByRole("dialog", { name: "Block Olivia?" }).getByRole("button", { name: "Block Olivia" }).click();
  await page.clock.runFor(1500);
  for (const [name, url] of [["Circles", /circles/], ["Discover", /discover/]] as const) {
    await page.getByRole("navigation").getByRole("link", { name }).first().click();
    await page.waitForURL(url);
    await page.clock.runFor(1500);
  }
  const chips = page.locator("main").filter({ visible: true }).getByRole("listitem");
  await page.getByRole("button", { name: /^See everyone/ }).filter({ visible: true }).click();
  await expect(chips.first()).toBeVisible();
  expect(await chips.allTextContents()).not.toContain("Olivia");
});
