import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { IDS, signIn } from "./helpers";

/**
 * Relationship journal and End connection (ux.md §10): UX-033 to UX-046, at 375, 768 and 1280.
 * Set JOURNAL_SHOTS=<dir> to also save review screenshots.
 */

const LILY = `/connections/${IDS.samLily}`;
const USER = (n: number) => `00000000-0000-4000-8001-${String(n).padStart(12, "0")}`;
const [MEI, RAVI, SAM, KEN, LILY_ID] = [6, 7, 8, 10, 11].map(USER);
const DB = "pc.mock.db";
const PRIVACY =
  "Only you can see this in the app. Notes are encrypted before they're stored. The people who run the service hold the key, so please don't write anything here you must keep secret.";
const shots = process.env.JOURNAL_SHOTS;

const shot = async (page: Page, name: string, fullPage = true) => {
  if (!shots) return;
  await page.mouse.move(0, 0);
  await page.waitForTimeout(400); // colour transitions
  // Let the last toast go, so it does not cover the page.
  if (fullPage) await page.clock.runFor(7000);
  await page.screenshot({ path: `${shots}/${name}-${test.info().project.name}.png`, fullPage });
};
/** Open a page as another seeded person, in the same mock world. */
async function as(page: Page, userId: string, path: string) {
  await page.evaluate(([key, id]) => {
    const db = JSON.parse(sessionStorage.getItem(key)!);
    db.session.user_id = id;
    sessionStorage.setItem(key, JSON.stringify(db));
  }, [DB, userId]);
  await page.goto(path);
  await page.locator("main").first().waitFor();
}
/** Change the mock world (never note text: that is not in storage). */
async function changeDb(page: Page, fn: string) {
  await page.evaluate(([key, body]) => {
    const db = JSON.parse(sessionStorage.getItem(key)!);
    new Function("db", body)(db);
    sessionStorage.setItem(key, JSON.stringify(db));
  }, [DB, fn]);
}
const notesArea = (page: Page) => page.getByRole("region", { name: "Your notes" });
const itemsArea = (page: Page) => page.getByRole("region", { name: "Open items", exact: true });
/** Not the router's own route announcer, which is an alert too. */
const alertOf = (page: Page) => page.locator("main [role=alert]");
const box = (page: Page) => page.getByLabel("What do you want to remember?");
const save = (page: Page) => page.getByRole("button", { name: "Save note" });
const toast = (page: Page, text: string) => expect(page.getByRole("status").filter({ hasText: text })).toBeVisible();
const open = async (page: Page, persona = "Sam", path = LILY) => {
  await signIn(page, persona, path);
  await expect(box(page)).toBeVisible();
};
/** A connection with nothing written: Mei accepts Ravi. */
async function openEmpty(page: Page) {
  await signIn(page, "Mei", "/connections");
  await page.getByRole("button", { name: "Accept", exact: true }).click();
  await page.getByRole("link", { name: "Ravi", exact: true }).click();
  await expect(box(page)).toBeVisible();
}
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const accents = (page: Page) => page.locator("main button:visible, main a:visible").evaluateAll(
  (els) => els.filter((el) => getComputedStyle(el).backgroundColor === "rgb(194, 65, 12)").map((el) => el.textContent));

// --- UX-033 ---

test("UX-033: the privacy text is on screen, word for word, wherever notes can be written", async ({ page }) => {
  await openEmpty(page);
  const check = async () => {
    await expect(notesArea(page).getByText(PRIVACY, { exact: true })).toBeVisible();
    await expect(notesArea(page).getByText("Never used for matching or suggestions.", { exact: true })).toBeVisible();
    const text = await notesArea(page).getByText(PRIVACY).boundingBox();
    expect(text!.y + text!.height).toBeLessThanOrEqual((await box(page).boundingBox())!.y);
    await expect(page.locator("main")).not.toContainText(/nobody can read|never shared with the admin|\bsecure\b/i);
  };
  await check();
  await shot(page, "person-empty");
  await page.goto("/connections");
  await as(page, SAM, LILY);
  await check();
  await shot(page, "person");
  await page.getByRole("button", { name: "Edit note from 14 November" }).click();
  await check();
});

// --- UX-034 ---

test("UX-034: a note is saved, edited and deleted in place", async ({ page }) => {
  await openEmpty(page);
  await expect(notesArea(page).getByText("Nothing here yet. Two lines after you meet is plenty.")).toBeVisible();
  await expect(save(page)).toBeDisabled();
  await box(page).fill("First line\nsecond line <b>not bold</b> 中文");
  await save(page).click();
  await toast(page, "Note saved.");
  await expect(box(page)).toHaveValue("");
  await expect(box(page)).toBeFocused();
  const note = notesArea(page).getByRole("article");
  await expect(note.locator("p")).toHaveText("First line\nsecond line <b>not bold</b> 中文", { useInnerText: true });
  await expect(note.locator("b")).toHaveCount(0);
  await expect(note.getByRole("heading", { level: 3 })).toHaveText("17 November");

  await box(page).fill("Newer");
  await save(page).click();
  await expect(notesArea(page).getByRole("article").first()).toContainText("Newer");
  // Same day: the two actions must still have different names.
  const names = await notesArea(page).getByRole("button", { name: /^Delete note from/ }).evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
  expect(names[0]).toMatch(/^Delete note from 17 November, \d\d:\d\d$/);

  await notesArea(page).getByRole("button", { name: /^Edit note from/ }).first().click();
  const editor = notesArea(page).getByLabel(/^Your note from/);
  await expect(editor).toBeFocused();
  await editor.fill("Newer, changed");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(notesArea(page).getByRole("article").first()).toContainText("Newer, changed");
  await expect(notesArea(page).getByRole("article").first().getByRole("heading")).toContainText("edited 17 Nov");
  await expect(notesArea(page).getByRole("button", { name: /^Edit note from/ }).first()).toBeFocused();

  await notesArea(page).getByRole("button", { name: /^Delete note from/ }).first().click();
  const dialog = page.getByRole("dialog", { name: "Delete this note?" });
  await expect(dialog).toContainText("It can't be brought back.");
  await expect(dialog.getByRole("button", { name: "Keep note" })).toBeFocused();
  await dialog.getByRole("button", { name: "Delete note" }).click();
  await toast(page, "Note deleted.");
  await expect(notesArea(page).getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "Your notes" })).toBeFocused();
  await expect(page.locator("main")).not.toContainText("Newer, changed");
});

test("UX-034: an open item is added, ticked, unticked, edited and deleted in place", async ({ page }) => {
  await openEmpty(page);
  const items = itemsArea(page);
  await expect(items.getByText("Nothing to follow up.")).toBeVisible();
  const input = items.getByLabel("Add an open item");
  await input.fill("Send the cost sheet");
  await input.press("Enter");
  await expect(items.getByRole("listitem")).toHaveCount(1);
  await expect(input).toBeFocused();
  await input.fill("Introduce Grace");
  await items.getByRole("button", { name: "Add" }).click();
  await expect(items.getByRole("listitem")).toHaveCount(2);

  const tick = items.getByRole("checkbox", { name: /Send the cost sheet/ });
  await tick.check();
  await expect(items.getByRole("listitem").last()).toContainText("Send the cost sheet · Done");
  expect(await items.getByRole("listitem").last().getByText("Send the cost sheet", { exact: true }).evaluate((e) => getComputedStyle(e).textDecorationLine)).toBe("line-through");
  await expect(tick).toBeFocused();
  await tick.uncheck();
  await expect(items.getByRole("listitem").first()).toContainText("Send the cost sheet");
  await expect(items.getByText("Done")).toHaveCount(0);

  await items.getByRole("button", { name: "Edit item: Introduce Grace" }).click();
  await items.getByLabel("Your open item").fill("Introduce Grace and Felix");
  await items.getByLabel("Your open item").press("Enter");
  await expect(items.getByRole("button", { name: "Edit item: Introduce Grace and Felix" })).toBeFocused();

  await items.getByRole("button", { name: "Delete item: Send the cost sheet" }).click();
  await toast(page, "Item deleted.");
  await expect(page.getByRole("button", { name: /undo/i })).toHaveCount(0);
  await expect(items.getByRole("listitem")).toHaveCount(1);
});

for (const [kind, status] of [["a server error", "500"], ["a network error", "network"]]) {
  test(`UX-034: ${kind} on save keeps the text, says so, and Retry saves it`, async ({ page }) => {
    await open(page, "Sam", `${LILY}?mock_fail=1&mock_fail_status=${status}&mock_fail_on=${encodeURIComponent("POST /connections/{connection_id}/notes")}`);
    await box(page).fill("Kept through the failure");
    await save(page).click();
    await expect(alertOf(page)).toContainText("Couldn't save your note. Your text is still here.");
    await expect(box(page)).toHaveValue("Kept through the failure");
    await expect(box(page)).toBeFocused();
    await expect.poll(() => accents(page)).toEqual(["Save note"]);
    if (status === "500") await shot(page, "save-failed");
    await page.getByRole("button", { name: "Retry" }).click();
    await toast(page, "Note saved.");
    await expect(notesArea(page).getByRole("article").first()).toContainText("Kept through the failure");
    await expect(alertOf(page)).toHaveCount(0);
  });

  test(`UX-034: ${kind} on edit, delete and item changes loses nothing`, async ({ page }) => {
    const fail = (op: string) => `${LILY}?mock_fail=1&mock_fail_status=${status}&mock_fail_on=${encodeURIComponent(op)}`;
    await open(page, "Sam", fail("PUT /connections/{connection_id}/notes/{note_id}"));
    await page.getByRole("button", { name: "Edit note from 14 November" }).click();
    await page.getByLabel("Your note from 14 November").fill("Changed");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(alertOf(page)).toContainText("Couldn't save your note. Your text is still here.");
    await expect(page.getByLabel("Your note from 14 November")).toHaveValue("Changed");
    await page.getByRole("button", { name: "Retry" }).click();
    await expect(notesArea(page).getByRole("article").nth(1)).toContainText("Changed");

    await page.goto(fail("DELETE /connections/{connection_id}/notes/{note_id}"));
    await page.getByRole("button", { name: "Delete note from 16 November" }).click();
    const dialog = page.getByRole("dialog", { name: "Delete this note?" });
    await dialog.getByRole("button", { name: "Delete note" }).click();
    await expect(dialog.getByRole("alert")).toContainText("Couldn't delete your note. Nothing changed.");
    await expect(dialog.getByRole("button", { name: "Retry" })).toBeFocused();
    await dialog.getByRole("button", { name: "Retry" }).click();
    await expect(notesArea(page).getByRole("article")).toHaveCount(2);

    await page.goto(fail("POST /connections/{connection_id}/items"));
    await itemsArea(page).getByLabel("Add an open item").fill("Kept item");
    await itemsArea(page).getByRole("button", { name: "Add" }).click();
    await expect(alertOf(page)).toContainText("Couldn't save your item. Your text is still here.");
    await expect(itemsArea(page).getByLabel("Add an open item")).toHaveValue("Kept item");
    await page.getByRole("button", { name: "Retry" }).click();
    await expect(itemsArea(page).getByRole("checkbox", { name: "Kept item" })).toBeVisible();

    await page.goto(fail("PUT /connections/{connection_id}/items/{item_id}"));
    await itemsArea(page).getByRole("checkbox", { name: /printed workbooks/ }).click();
    await expect(alertOf(page)).toContainText("Couldn't change this item.");
    await expect(itemsArea(page).getByRole("checkbox", { name: /printed workbooks/ })).not.toBeChecked();
  });
}

// --- UX-035 ---

test("UX-035: length limits show before the server is asked, with the text kept", async ({ page }) => {
  await open(page);
  await box(page).fill("x".repeat(3499));
  await expect(notesArea(page).getByText(/of 4,000 characters/)).toHaveCount(0);
  await box(page).fill("x".repeat(3500));
  await expect(notesArea(page).getByText("3,500 of 4,000 characters")).toBeVisible();
  await expect(notesArea(page).getByRole("status")).toHaveText("");
  await box(page).fill("x".repeat(3950));
  await expect(notesArea(page).getByRole("status")).toHaveText("About 60 characters left.");
  await box(page).fill("x".repeat(4000));
  await expect(save(page)).toBeEnabled();
  await box(page).fill("x".repeat(4001));
  await expect(notesArea(page).getByText("Keep it under 4,000 characters: 4,001 now.")).toBeVisible();
  await expect(save(page)).toBeDisabled();
  await expect(box(page)).toHaveValue("x".repeat(4001));
  // Counted as the server counts: characters, so 4,000 emoji are allowed.
  await box(page).fill("😀".repeat(4000));
  await expect(save(page)).toBeEnabled();
  await box(page).fill("");

  const input = itemsArea(page).getByLabel("Add an open item");
  await input.fill("y".repeat(281));
  await expect(itemsArea(page).getByText("Keep it under 280 characters.", { exact: true })).toBeVisible();
  await expect(itemsArea(page).getByRole("button", { name: "Add" })).toBeDisabled();
  await expect(input).toHaveValue("y".repeat(281));
});

test("UX-035: the 51st open item and the 200th note are refused with their message, text kept", async ({ page }) => {
  await open(page, "Sam", `${LILY}?mock_journal=limits`);
  const items = itemsArea(page);
  const input = items.getByLabel("Add an open item");
  await input.fill("The fiftieth");
  await input.press("Enter");
  await expect(items.getByRole("checkbox", { name: "The fiftieth" })).toBeVisible();
  await input.fill("The fifty-first");
  await expect(items.getByText("You have 50 open items with Lily. Finish or delete one first.")).toBeVisible();
  await expect(items.getByRole("button", { name: "Add" })).toBeDisabled();
  await expect(input).toHaveValue("The fifty-first");
  // Reopening a done item is refused by the server itself.
  await items.getByRole("checkbox", { name: /Share the grant link/ }).click();
  await expect(items.getByRole("alert")).toContainText("You have 50 open items with Lily. Finish or delete one first.");
  await expect(items.getByRole("checkbox", { name: /Share the grant link/ })).toBeChecked();

  for (const n of [198, 199, 200]) {
    await box(page).fill(`Note ${n}`);
    await save(page).click();
    await expect(box(page)).toHaveValue("");
  }
  await box(page).fill("One too many");
  await expect(notesArea(page).getByText("You've reached 200 notes about Lily. Delete one to add another.")).toBeVisible();
  await expect(save(page)).toBeDisabled();
  await expect(box(page)).toHaveValue("One too many");
});

for (const [op, code, text, message] of [
  ["notes", "note_too_long", "Fine here", "Keep it under 4,000 characters: 4,112 now."],
  ["notes", "note_limit", "Fine here", "You've reached 200 notes about Lily. Delete one to add another."],
  ["items", "item_too_long", "Fine here", "Keep it under 280 characters."],
  ["items", "item_limit", "Fine here", "You have 50 open items with Lily. Finish or delete one first."],
]) {
  test(`UX-035: ${code} from the server shows its message, with the text kept`, async ({ page }) => {
    await open(page, "Sam", `${LILY}?mock_fail=1&mock_fail_status=${code}&mock_fail_on=${encodeURIComponent(`POST /connections/{connection_id}/${op}`)}`);
    const area = op === "notes" ? notesArea(page) : itemsArea(page);
    const field = op === "notes" ? box(page) : area.getByLabel("Add an open item");
    await field.fill(text);
    await area.getByRole("button", { name: op === "notes" ? "Save note" : "Add", exact: true }).click();
    await expect(area.getByText(message, { exact: true })).toBeVisible();
    await expect(field).toHaveValue(text);
    await expect(page.getByText("Couldn't save")).toHaveCount(0);
  });
}

// --- UX-036 ---

test("UX-036: note text is never on the list, in the address or in device storage, even after leaving the page", async ({ page }) => {
  const WORD = "zebrafinch";
  const urls: string[] = [];
  page.on("request", (r) => urls.push(r.url()));
  page.on("framenavigated", (f) => urls.push(f.url()));
  await open(page);
  await box(page).fill(`Typed ${WORD}`);
  await save(page).click();
  await expect(notesArea(page).getByRole("article").first()).toContainText(WORD);
  await itemsArea(page).getByLabel("Add an open item").fill(`Item ${WORD}`);
  await itemsArea(page).getByLabel("Add an open item").press("Enter");
  await expect(itemsArea(page).getByRole("checkbox", { name: `Item ${WORD}` })).toBeVisible();
  await box(page).fill(`Draft ${WORD}`);

  const stored = () => page.evaluate(async () => {
    const dbs = (await indexedDB.databases()).map((d) => d.name);
    const cached = "caches" in window ? await caches.keys() : [];
    return JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie, dbs, cached, history.state, location.href]);
  });
  const seeded = ["tutoring service for low-income families, still", "Two centres said yes", "landlord contact", "printed workbooks", "Talked about youth hiring", "Return the book"];
  for (const t of [WORD, ...seeded]) expect(await stored()).not.toContain(t);

  await box(page).fill("");
  await page.getByRole("main").getByRole("link", { name: "Connections" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Connections" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Past connections" })).toBeVisible();
  // The whole document, hidden pages included: the router keeps visited pages mounted.
  const html = () => page.evaluate(() => document.documentElement.outerHTML);
  await expect.poll(async () => (await html()).includes(WORD)).toBe(false);
  for (const t of seeded) expect(await html()).not.toContain(t);
  for (const t of [WORD, ...seeded]) expect(await stored()).not.toContain(t);
  await expect(page.getByRole("article", { name: "Lily" })).toContainText("4 notes · 3 open items");

  await page.getByRole("button", { name: "Show notes (3) about Grace" }).click();
  await expect(page.locator("main")).toContainText("Talked about youth hiring");
  await page.getByRole("button", { name: "Hide notes about Grace" }).click();
  expect(await html()).not.toContain("Talked about youth hiring");
  expect(urls.join(" ")).not.toContain(WORD);
});

test("UX-036: an opened Past entry does not stay in the hidden copy of the list", async ({ page }) => {
  await signIn(page, "Sam", "/connections");
  await page.getByRole("button", { name: "Show notes (3) about Grace" }).click();
  await expect(page.locator("main")).toContainText("Talked about youth hiring");
  await page.getByRole("navigation").getByRole("link", { name: "Circles" }).filter({ visible: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Circles" })).toBeVisible();
  // The router keeps the list mounted and hidden: that copy is what is checked.
  await expect(page.locator("h1", { hasText: "Connections" })).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => document.documentElement.outerHTML.includes("Talked about youth hiring"))).toBe(false);
});

test("UX-036: signing out leaves no note text in the document", async ({ page }, info) => {
  test.skip(info.project.name !== "laptop", "the rail has Sign out from 1024 px");
  await open(page);
  await page.getByRole("navigation").getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(/login/);
  await expect.poll(() => page.evaluate(() => document.documentElement.outerHTML.includes("Two centres said yes"))).toBe(false);
});

// --- UX-037 and the list ---

test("UX-037: the list order, with every section present", async ({ page }) => {
  await signIn(page, "Sam", "/connections");
  await expect(page.getByRole("heading", { name: "Connected", exact: true })).toBeVisible();
  await page.getByRole("heading", { name: "Past connections" }).waitFor();
  // Any saved write puts the mock world in storage; declare a block through the page data.
  await changeDb(page, `
    const at = db.requests[0].created_at;
    db.requests.push({ id: "r-in", sender: "${RAVI}", recipient: "${SAM}", status: "pending", created_at: at });
    db.requests.push({ id: "r-out", sender: "${SAM}", recipient: "${MEI}", status: "pending", created_at: at });
    db.blocks.push({ blocker: "${SAM}", blocked: "${KEN}", created_at: at });`);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Blocked" })).toBeVisible();
  await expect(page.getByText("Your average rating")).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([
    "Needs your reply", "Waiting on them", "Connected", "Past connections", "Who you enjoy meeting", "Your journal file", "Blocked",
  ]);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await shot(page, "list-full");
});

test("chapter: timeline in words, counts, and two actions that land on the card and the box", async ({ page }) => {
  await signIn(page, "Sam", "/connections");
  const chapter = page.getByRole("article", { name: "Lily" });
  await expect(chapter).toContainText("Connected 5 days");
  await expect(chapter.getByRole("listitem")).toHaveText([
    "Connected on 12 Nov 2026", "Contact details: you sharing · Lily not yet", "First check-in: you met", "Second check-in: not reported by you yet",
  ]);
  await expect(chapter).toContainText("3 notes · 2 open items");
  await expect(chapter.locator("[data-cover]")).toHaveAttribute("aria-hidden", "true");
  await expect(chapter).not.toContainText("How did it go");
  await chapter.getByRole("link", { name: "Prepare" }).click();
  await expect(page.getByRole("heading", { name: "Before you meet Lily" })).toBeFocused();
  expect(page.url()).not.toContain("#");
  await page.goto("/connections");
  await page.getByRole("link", { name: "Write a note about Lily" }).click();
  await expect(box(page)).toBeFocused();
});

test("chapter: the nudge shows 14 days on without an own check-in, and stops once reported", async ({ page }) => {
  await signIn(page, "Lily", "/connections");
  const chapter = page.getByRole("article", { name: "Sam" });
  await expect(chapter).toContainText("1 note · 1 open item");
  // Sam reported, Lily did not: Sam's report is not shown as Lily's.
  await expect(chapter).toContainText("First check-in: not reported by you yet");
  await expect(chapter).not.toContainText("How did it go");
  await changeDb(page, `db.connections[0].connected_at = new Date(Date.parse(db.connections[0].connected_at) - 9 * 86400000).toISOString();`);
  await page.reload();
  await expect(chapter).toContainText("Connected 14 days");
  await expect(chapter).toContainText("How did it go with Sam? Add your first check-in.");
  await changeDb(page, `db.connections[0].follow_ups.push({ number: 1, reporter: "${LILY_ID}", met: false, period_start: null, period_end: null, usefulness: null });`);
  await page.reload();
  await expect(chapter).toContainText("First check-in: reported by you");
  await expect(chapter).not.toContainText("How did it go");
});

test("chapter: never states the other person's check-in as the reader's own", async ({ page }) => {
  await signIn(page, "Lily", "/connections");
  const chapter = page.getByRole("article", { name: "Sam" });
  await chapter.waitFor();
  // Lily says they did not meet; Sam says they did. The API's `met` is then true for both.
  await changeDb(page, `db.connections[0].follow_ups.push({ number: 1, reporter: "${LILY_ID}", met: false, period_start: null, period_end: null, usefulness: null });`);
  await page.reload();
  await expect(chapter).toContainText("First check-in: reported by you");
  await expect(chapter).not.toContainText("you met");
});

// --- UX-038 ---

test("UX-038: the prep card quotes the reader's own dated notes and works with AI off", async ({ page }) => {
  await open(page, "Sam", `${LILY}?mock_ai=ai_unavailable`);
  const toggle = page.getByRole("button", { name: "Prepare for our next meet-up" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const card = page.locator(`#${await toggle.getAttribute("aria-controls")}`);
  await expect(page.getByRole("heading", { level: 2, name: "Before you meet Lily" })).toBeFocused();
  await expect(card.getByRole("heading", { level: 3 })).toHaveText(["Last time", "From your note", "Open items", "From your open items", "Questions you could ask"]);
  await expect(card).toContainText("You met, and rated it 4 of 5.");
  await expect(card.locator("figcaption")).toHaveText([/^From your note, 16 November/, "From your note, 14 November", "From your note, 12 November"]);
  await expect(card.locator("blockquote").first()).toHaveText(/^[^]{1,220}…$/);
  await expect(card.getByRole("region", { name: "From your open items" }).getByRole("listitem")).toHaveText([/^Did this happen: Send/, /^Did this happen: Introduce/]);
  await expect(card.getByRole("region", { name: "Questions you could ask" })).not.toContainText("Did this happen");
  await expect(card).toContainText("What would make the next month a good one for you?");
  await expect(card).toContainText("Put together from your notes, your check-ins and what Lily shows on this page.");
  await expect(page.locator("main")).not.toContainText(/\bAI\b|suggested by|generated/i);
  await shot(page, "prep");
  await card.getByRole("button", { name: /^Read in full/ }).click();
  await expect(notesArea(page).getByRole("heading", { name: "16 November" })).toBeFocused();

  // It follows what is written while it is open.
  await box(page).fill("Fresh from today");
  await save(page).click();
  await expect(card.locator("blockquote").first()).toHaveText("Fresh from today");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
});

test("UX-038: more than five open items are counted, not listed", async ({ page }) => {
  await open(page, "Sam", `${LILY}?mock_journal=limits`);
  await page.getByRole("button", { name: "Prepare for our next meet-up" }).click();
  const card = page.locator("#prep-card");
  await expect(card).toContainText("and 44 more below");
  await expect(card.getByRole("region", { name: "Open items", exact: true }).getByRole("listitem")).toHaveCount(5);
});

test("UX-038: nothing from the other person's check-ins, whether or not they reported", async ({ page }) => {
  await open(page, "Lily");
  const card = page.locator("#prep-card");
  await page.getByRole("button", { name: "Prepare for our next meet-up" }).click();
  await expect(card).toContainText("You connected on 12 November. You haven't reported a meet-up yet.");
  await expect(card).not.toContainText(/You met|of 5/);
  // Lily has written a note, so give Lily a report and Sam a different one: each sees their own.
  await changeDb(page, `db.connections[0].follow_ups.push({ number: 1, reporter: "${LILY_ID}", met: true, period_start: "2026-11-13", period_end: null, usefulness: 2 });`);
  await as(page, SAM, LILY);
  await page.getByRole("button", { name: "Prepare for our next meet-up" }).click();
  await expect(card).toContainText("You met, and rated it 4 of 5.");
  await expect(card).not.toContainText(/2 of 5|13 Nov|Reported by Lily/);
});

test("UX-038: with nothing written, the card still helps", async ({ page }) => {
  await openEmpty(page);
  await page.getByRole("button", { name: "Prepare for our next meet-up" }).click();
  const card = page.locator("#prep-card");
  await expect(card.getByRole("heading", { level: 3 })).toHaveText(["Last time", "Questions you could ask"]);
  await expect(card).toContainText("You connected on 17 November. You haven't reported a meet-up yet.");
  await expect(card).toContainText("What would make the next month a good one for you?");
  await expect(card).toContainText("Nothing noted yet. Write a line after you meet.");
  await shot(page, "prep-empty");
});

// --- UX-039, UX-040 ---

const endButton = (page: Page) => page.getByRole("button", { name: "End this connection" });
const endDialog = (page: Page, name = "Lily") => page.getByRole("dialog", { name: `End your connection with ${name}?` });

test("UX-039: the end dialog lists true counts and consequences, starts on Keep connection, and Cancel changes nothing", async ({ page }) => {
  await open(page);
  const before = await page.locator("main").innerText();
  await endButton(page).click();
  const dialog = endDialog(page);
  await expect(dialog.getByRole("button", { name: "Keep connection" })).toBeFocused();
  await expect(dialog.getByRole("listitem")).toHaveText([
    "Your 3 notes and 3 items about Lily, done ones included, will be deleted.",
    "Contact sharing ends both ways. Details already seen can't be unseen.",
    "Your check-in rating and dates are deleted too.",
    "Lily won't get a message, but you'll no longer be in their connections. Anything they wrote for themselves stays with them.",
    "This can't be undone. You can send a new request later.",
  ]);
  await shot(page, "end-dialog", false);
  await dialog.getByRole("button", { name: "Keep connection" }).click();
  await expect(dialog).toBeHidden();
  await expect(endButton(page)).toBeFocused();
  expect(await page.locator("main").innerText()).toBe(before);
  // The counts follow what was just written.
  await box(page).fill("A fourth");
  await save(page).click();
  await expect(notesArea(page).getByRole("article")).toHaveCount(4);
  await endButton(page).click();
  await expect(dialog.getByRole("listitem").first()).toHaveText("Your 4 notes and 3 items about Lily, done ones included, will be deleted.");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page.locator("main")).not.toContainText(/remove/i);
});

test("UX-039: without notes the first line is left out", async ({ page }) => {
  await openEmpty(page);
  await endButton(page).click();
  await expect(endDialog(page, "Ravi").getByRole("listitem")).toHaveCount(4);
  await expect(endDialog(page, "Ravi")).not.toContainText("will be deleted");
});

test("UX-039: the counts are true even while my own block hides the notes", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "More options for Lily" }).click();
  await page.getByRole("button", { name: "Block Lily" }).click();
  await page.getByRole("dialog", { name: "Block Lily?" }).getByRole("button", { name: "Block Lily" }).click();
  await expect(page.getByText("You blocked Lily, so your notes about them are hidden.")).toBeVisible();
  await endButton(page).click();
  await expect(endDialog(page).getByRole("listitem").first()).toHaveText("Your 3 notes and 3 items about Lily, done ones included, will be deleted.");
});

test("UX-039: a failed end says nothing changed, and Retry works", async ({ page }) => {
  await open(page, "Sam", `${LILY}?mock_fail=1&mock_fail_on=${encodeURIComponent("POST /connections/{connection_id}/remove")}`);
  await endButton(page).click();
  const dialog = endDialog(page);
  await dialog.getByRole("button", { name: "End connection" }).click();
  await expect(dialog.getByRole("button", { name: "Ending…" })).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "Keep connection" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(dialog.getByRole("alert")).toContainText("Couldn't end the connection. Nothing changed.");
  await expect(dialog.getByRole("button", { name: "Retry" })).toBeFocused();
  await dialog.getByRole("button", { name: "Retry" }).click();
  await page.waitForURL(/\/connections$/);
});

test("UX-040: the remover sees no trace; the other person sees a read-only Past entry that names no remover", async ({ page }) => {
  await open(page);
  await endButton(page).click();
  await endDialog(page).getByRole("button", { name: "End connection" }).click();
  await page.waitForURL(/\/connections$/);
  await toast(page, "You and Lily are no longer connected.");
  await expect(page.getByRole("heading", { level: 1, name: "Connections" })).toBeFocused();
  await expect(page.getByRole("heading", { name: "No connections yet" })).toBeVisible();
  await page.clock.runFor(7000);
  await expect(page.locator("main")).not.toContainText("Lily");
  await page.goBack().catch(() => {});
  await page.goto(LILY);
  await expect(page.getByRole("heading", { name: "We couldn't find that page" })).toBeVisible();

  await as(page, LILY_ID, "/connections");
  const past = page.getByRole("region", { name: "Past connections" });
  await expect(past).toContainText("People you're no longer connected with. Your notes are read-only. Delete them whenever you like.");
  await expect(past).toContainText("Connected 12 Nov 2026, ended 17 Nov 2026");
  await expect(page.getByRole("heading", { name: "No connections yet" })).toBeVisible();
  await past.getByRole("button", { name: "Show notes (2) about Sam" }).click();
  await expect(past).toContainText("Very direct, which helps.");
  await expect(past.getByRole("link")).toHaveCount(0);
  await expect(past.getByRole("img")).toHaveCount(0);
  await expect(past.locator("[data-cover]")).toHaveCount(0);
  await expect(past.getByRole("button", { name: /edit|prepare/i })).toHaveCount(0);
  await expect(past.getByRole("textbox")).toHaveCount(0);
  await expect(past).not.toContainText(/ended by|removed|Sam ended|you ended|check-in/i);
  await shot(page, "past-open");
  await page.goto(LILY);
  await expect(page.getByRole("heading", { name: "We couldn't find that page" })).toBeVisible();
});

test("UX-040: with nothing kept, the other person sees nothing; Past entries go when their last note does", async ({ page }) => {
  await signIn(page, "Grace", "/connections");
  await expect(page.getByRole("heading", { name: "Your journal file" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Past connections" })).toHaveCount(0);

  await page.getByRole("button", { name: "Export my journal" }).click();
  await page.keyboard.press("Escape");
  await signIn(page, "Sam", "/connections");
  const past = page.getByRole("region", { name: "Past connections" });
  await past.getByRole("button", { name: "Show notes (3) about Grace" }).click();
  await past.getByRole("button", { name: /^Delete item from/ }).click();
  await toast(page, "Item deleted.");
  await expect(past.getByRole("heading", { name: "Past connections" })).toBeFocused();
  await past.getByRole("button", { name: /^Delete note from/ }).first().click();
  await page.getByRole("dialog", { name: "Delete this note?" }).getByRole("button", { name: "Delete note" }).click();
  await expect(past.getByRole("button", { name: "Hide notes about Grace" })).toBeVisible();
  await expect(past.getByRole("heading", { name: "Past connections" })).toBeFocused();
  await past.getByRole("button", { name: "Delete all my notes about Grace" }).click();
  const dialog = page.getByRole("dialog", { name: "Delete all your notes about Grace?" });
  await expect(dialog.getByRole("button", { name: "Keep notes" })).toBeFocused();
  await dialog.getByRole("button", { name: "Delete all" }).click();
  await expect(page.getByRole("heading", { name: "Past connections" })).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1, name: "Connections" })).toBeFocused();
});

// --- UX-041 ---

test("UX-041: my block hides notes, items and Prepare; Unblock restores them", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "More options for Lily" }).click();
  await page.getByRole("button", { name: "Block Lily" }).click();
  await page.getByRole("dialog", { name: "Block Lily?" }).getByRole("button", { name: "Block Lily" }).click();
  await expect(page.getByText("You blocked Lily, so your notes about them are hidden. Unblock to see them again.")).toBeVisible();
  await expect(box(page)).toHaveCount(0);
  await expect(itemsArea(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Prepare for our next meet-up" })).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText("Two centres said yes");
  await shot(page, "blocked");
  await page.getByRole("link", { name: "Unblock to see them again." }).click();
  await expect(page.getByRole("heading", { name: "Blocked" })).toBeFocused();
  const chapter = page.getByRole("article", { name: "Lily" });
  await expect(chapter).not.toContainText(/note|open item/i);
  await expect(chapter.getByRole("link", { name: "Prepare" })).toHaveCount(0);
  await page.getByRole("button", { name: "Unblock" }).click();
  await expect(chapter).toContainText("3 notes · 2 open items");
  await chapter.getByRole("link", { name: "Lily", exact: true }).click();
  await expect(notesArea(page).getByRole("article")).toHaveCount(3);
});

test("UX-041: being blocked changes nothing in the journal", async ({ page }) => {
  const journal = async () => {
    await page.getByRole("button", { name: "Prepare for our next meet-up" }).click();
    await expect(page.locator("#prep-card")).toContainText("Put together from");
    // Ids come from useId and may differ between two loads.
    return (await page.locator("main .grid > div").first().innerHTML()).replace(/(id|for|aria-[a-z]+)="[^"]*"/g, "");
  };
  await open(page);
  const before = await journal();
  await page.goto("/connections");
  const listBefore = await page.getByRole("article", { name: "Lily" }).innerText();
  await changeDb(page, `db.blocks.push({ blocker: "${LILY_ID}", blocked: "${SAM}", created_at: db.requests[0].created_at });`);
  await page.goto(LILY);
  await expect(box(page)).toBeVisible();
  expect(await journal()).toBe(before);
  await box(page).fill("Still writable");
  await save(page).click();
  await toast(page, "Note saved.");
  await page.goto("/connections");
  expect(await page.getByRole("article", { name: "Lily" }).innerText()).toBe(listBefore);
});

// --- UX-042 ---

test("UX-042: the reflection shows four figures and one sentence, and names and ranks no one", async ({ page }) => {
  await signIn(page, "Sam", "/connections");
  const panel = page.getByRole("region", { name: "Who you enjoy meeting" });
  await expect(panel.getByRole("term")).toHaveText(["Check-ins you reported", "Times you met", "Your average rating", "Open items"]);
  await expect(panel.getByRole("definition")).toHaveText(["1", "1", "4 of 5", "2"]);
  await expect(panel).toContainText("People you rated 4 or 5 most often care about Sustainability and Social impact.");
  await expect(panel).toContainText("From your own check-ins and notes. Only you can see it. It changes nothing about who you're shown.");
  await expect(panel).not.toContainText(/Lily|Grace|\btop\b|\bbest\b|#1/i);
  await shot(page, "list");
});

test("UX-042: with no ratings there are no figures, only how to start", async ({ page }) => {
  await signIn(page, "Mei", "/connections");
  const panel = page.getByRole("region", { name: "Who you enjoy meeting" });
  await expect(panel).toContainText("Rate a check-in to start seeing patterns here.");
  await expect(panel.getByRole("definition")).toHaveCount(0);
  await shot(page, "list-empty");
});

// --- UX-043 ---

test("UX-043: export waits for the tick, and the file holds what the sheet says", async ({ page }) => {
  await signIn(page, "Sam", "/connections");
  const button = page.getByRole("button", { name: "Export my journal" });
  await button.click();
  const sheet = page.getByRole("dialog", { name: "Export my journal" });
  await expect(sheet).toContainText("Your notes, open items and check-ins, with names and dates, including past connections.");
  await expect(sheet).toContainText("Contact details, anything others keep private, their check-ins or ratings, anyone you've blocked.");
  await expect(sheet).toContainText("This file holds your notes about other people, and it isn't encrypted. Keep it somewhere safe.");
  const md = sheet.getByRole("button", { name: "Download Markdown" });
  const json = sheet.getByRole("button", { name: "Download JSON" });
  await expect(md).toBeDisabled();
  await expect(json).toBeDisabled();
  await sheet.getByLabel("I understand").check();
  await shot(page, "export", false);

  let [download] = await Promise.all([page.waitForEvent("download"), json.click()]);
  expect(download.suggestedFilename()).toMatch(/^my-journal-2026-11-17\.json$/);
  const file = JSON.parse(readFileSync((await download.path())!, "utf8"));
  expect(file.connections.map((c: { display_name: string }) => c.display_name)).toEqual(["Lily", "Grace"]);
  expect(file.connections[0].notes).toHaveLength(3);
  expect(file.connections[0].items).toHaveLength(3);
  expect(file.connections[0].check_ins).toEqual([{ number: 1, met: true, period_start: null, period_end: null, rating: 4 }]);
  expect(file.connections[1].ended_at).not.toBeNull();
  expect(JSON.stringify(file)).not.toMatch(/example\.test|WhatsApp|Very direct|cost sheet/);
  await expect(sheet).toBeHidden();
  await expect(button).toBeFocused();

  // A new visit to the sheet needs a new tick.
  await button.click();
  await expect(md).toBeDisabled();
  await sheet.getByLabel("I understand").check();
  [download] = await Promise.all([page.waitForEvent("download"), md.click()]);
  expect(download.suggestedFilename()).toMatch(/\.md$/);
  const text = readFileSync((await download.path())!, "utf8");
  expect(text).toContain("## Lily");
  expect(text).toContain("Two centres said yes to a trial.");
  expect(text).not.toMatch(/example\.test|WhatsApp|Very direct/);
});

test("UX-043: anyone I blocked is left out, an empty journal has no buttons, and a failure downloads nothing", async ({ page }) => {
  await signIn(page, "Mei", "/connections");
  await expect(page.getByRole("heading", { name: "Blocked" })).toBeVisible();
  await page.getByRole("button", { name: "Export my journal" }).click();
  const sheet = page.getByRole("dialog", { name: "Export my journal" });
  await expect(sheet).toContainText("There's nothing to export yet.");
  await expect(sheet.getByRole("button", { name: /Download/ })).toHaveCount(0);
  await shot(page, "export-empty", false);

  await signIn(page, "Sam", `/connections?mock_fail=1&mock_fail_on=${encodeURIComponent("POST /journal/export")}`);
  await page.getByRole("button", { name: "Export my journal" }).click();
  await sheet.getByLabel("I understand").check();
  let downloads = 0;
  page.on("download", () => downloads++);
  await sheet.getByRole("button", { name: "Download JSON" }).click();
  await expect(sheet.getByText("Preparing your file…")).toBeVisible();
  await expect(sheet.getByRole("alert")).toContainText("Nothing was downloaded.");
  await expect(sheet.getByRole("button", { name: "Retry" })).toBeFocused();
  expect(downloads).toBe(0);
  const [download] = await Promise.all([page.waitForEvent("download"), sheet.getByRole("button", { name: "Retry" }).click()]);
  expect(download.suggestedFilename()).toMatch(/\.json$/);
});

// --- UX-044: keyboard only (axe is in a11y.spec.ts) ---

test("UX-044: write, edit, delete, prepare, end and export by keyboard alone", async ({ page }) => {
  await open(page);
  const { keyboard } = page;
  /** Tab until the control with this name has focus, so it is really in the tab order. */
  const tabTo = async (name: RegExp) => {
    for (let i = 0; i < 80; i++) {
      await keyboard.press("Tab");
      const focused = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        const labelled = el && "labels" in el ? [...((el as HTMLInputElement).labels ?? [])].map((l) => l.textContent).join(" ") : "";
        return el ? el.getAttribute("aria-label") ?? (labelled || el.textContent || "") : "";
      });
      if (name.test(focused.trim())) {
        const ring = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
        expect(ring, `focus ring on ${name}`).toBe("solid");
        return;
      }
    }
    throw new Error(`not reachable by Tab: ${name}`);
  };
  await tabTo(/^Prepare for our next meet-up$/);
  await keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Before you meet Lily" })).toBeFocused();
  await expect(page.locator("#prep-card")).toContainText("Put together from");
  await tabTo(/^Read in full/);
  await tabTo(/^What do you want to remember\?/);
  await keyboard.type("By keyboard");
  await tabTo(/^Save note$/);
  await keyboard.press("Enter");
  await expect(box(page)).toBeFocused();
  await expect(notesArea(page).getByRole("article").first()).toContainText("By keyboard");
  await tabTo(/^Edit note from 17 November$/);
  await keyboard.press("Enter");
  await keyboard.press("ControlOrMeta+a");
  await keyboard.type("By keyboard, edited");
  await tabTo(/^Save changes$/);
  await keyboard.press("Space");
  await expect(page.getByRole("button", { name: "Edit note from 17 November" })).toBeFocused();
  await tabTo(/^Delete note from 17 November$/);
  await keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Keep note" })).toBeFocused();
  await keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Delete note from 17 November" })).toBeFocused();
  await page.waitForTimeout(200); // no person presses Enter in the same instant as Escape
  await keyboard.press("Enter");
  await tabTo(/^Delete note$/);
  await keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Your notes" })).toBeFocused();
  await tabTo(/printed workbooks/);
  await keyboard.press("Space");
  await expect(itemsArea(page).getByRole("checkbox", { name: /printed workbooks/ })).toBeChecked();
  await expect(itemsArea(page).getByRole("checkbox", { name: /printed workbooks/ })).toBeFocused();
  await tabTo(/^Add an open item/);
  await keyboard.type("Typed item");
  await keyboard.press("Enter");
  await expect(itemsArea(page).getByRole("checkbox", { name: "Typed item" })).toBeVisible();
  await tabTo(/^End this connection$/);
  await keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Keep connection" })).toBeFocused();
  // The dialog keeps focus inside (the browser's own controls aside).
  for (let i = 0; i < 4; i++) {
    await keyboard.press("Tab");
    expect(await page.evaluate(() => !document.activeElement || document.activeElement === document.body || !!document.activeElement.closest("dialog"))).toBe(true);
  }
  await keyboard.press("Escape");
  await expect(endButton(page)).toBeFocused();
  await page.waitForTimeout(200);
  await keyboard.press("Enter");
  await tabTo(/^End connection$/);
  await keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Connections" })).toBeFocused();
  await tabTo(/^Show notes \(3\)/);
  await keyboard.press("Enter");
  await tabTo(/^Delete all my notes about Grace$/);
  await tabTo(/^Export my journal$/);
  await keyboard.press("Enter");
  await tabTo(/^I understand/);
  await keyboard.press("Space");
  await tabTo(/^Download JSON$/);
  const [download] = await Promise.all([page.waitForEvent("download"), keyboard.press("Enter")]);
  expect(download.suggestedFilename()).toMatch(/\.json$/);
});

test("UX-044: targets are at least 24 px, and main actions at least 44 px high", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Prepare for our next meet-up" }).click();
  await expect(page.locator("#prep-card")).toContainText("Put together from");
  const small = await page.locator("main button:visible, main input:visible, main textarea:visible").evaluateAll((els) =>
    els.filter((e) => { const r = e.getBoundingClientRect(); return r.width < 24 || r.height < 24; }).map((e) => e.outerHTML.slice(0, 120)));
  expect(small).toEqual([]);
  await box(page).fill("x");
  for (const b of [save(page), itemsArea(page).getByRole("button", { name: "Add" }), endButton(page)]) {
    expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
});

// --- UX-045 ---

test("UX-045: at most one accent-filled button on the person page, in every state", async ({ page }) => {
  await open(page, "Lily"); // not sharing: the Share button is there
  await expect(page.getByRole("button", { name: "Share my contact details" })).toBeVisible();
  await expect.poll(() => accents(page)).toEqual([]);
  await box(page).fill("Some text");
  await expect.poll(() => accents(page)).toEqual(["Save note"]);
  await page.getByRole("button", { name: "Prepare for our next meet-up" }).click();
  await page.getByRole("button", { name: /^Edit note from/ }).click();
  await page.getByLabel(/^Your note from/).fill("Edited");
  await itemsArea(page).getByLabel("Add an open item").fill("Item");
  await expect.poll(() => accents(page)).toEqual(["Save note"]);
  await endButton(page).click();
  await expect.poll(() => accents(page)).toEqual(["Save note"]);
});

// --- UX-046 ---

test("UX-046: an in-app link asks before unsaved text is lost", async ({ page }) => {
  await open(page);
  await box(page).fill("Unsaved");
  const link = page.getByRole("main").getByRole("link", { name: "Connections" });
  await link.click();
  const dialog = page.getByRole("dialog", { name: "Leave without saving this note?" });
  await expect(dialog.getByRole("button", { name: "Keep writing" })).toBeFocused();
  await shot(page, "leave", false);
  await dialog.getByRole("button", { name: "Keep writing" }).click();
  await expect(page).toHaveURL(new RegExp(IDS.samLily));
  await expect(box(page)).toHaveValue("Unsaved");
  await page.getByRole("navigation").getByRole("link", { name: "Circles" }).filter({ visible: true }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Leave" }).click();
  await page.waitForURL(/\/circles/);
  // Nothing was kept anywhere.
  await page.getByRole("navigation").getByRole("link", { name: "Connections" }).filter({ visible: true }).click();
  await page.getByRole("link", { name: "Write a note about Lily" }).click();
  await expect(box(page)).toHaveValue("");
  await link.click();
  await page.waitForURL(/\/connections$/);
});

test("UX-046: an edit in progress and the rail's Sign out ask too; saved text does not", async ({ page }, info) => {
  await open(page);
  await page.getByRole("button", { name: "Edit note from 14 November" }).click();
  await page.getByLabel("Your note from 14 November").fill("Half an edit");
  if (info.project.name === "laptop") await page.getByRole("button", { name: "Sign out" }).click();
  else await page.getByRole("main").getByRole("link", { name: "Connections" }).click();
  const dialog = page.getByRole("dialog", { name: "Leave without saving this note?" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Save changes" }).click();
  await toast(page, "Note saved.");
  await itemsArea(page).getByLabel("Add an open item").fill("Half an item");
  await page.getByRole("main").getByRole("link", { name: "Connections" }).click();
  await expect(page.getByRole("dialog", { name: "Leave without saving this item?" })).toBeVisible();
  await page.keyboard.press("Escape");
  await itemsArea(page).getByLabel("Add an open item").fill("");
  await page.getByRole("main").getByRole("link", { name: "Connections" }).click();
  await page.waitForURL(/\/connections$/);
});

test("UX-046: closing the tab uses the browser's warning, only with unsaved text", async ({ page }) => {
  await open(page);
  const warnings: string[] = [];
  page.on("dialog", (d) => { warnings.push(d.type()); void d.dismiss(); });
  await page.close({ runBeforeUnload: true }).catch(() => {});
  expect(warnings).toEqual([]);

  const again = await page.context().newPage();
  again.on("dialog", (d) => { warnings.push(d.type()); void d.accept(); });
  await open(again);
  await box(again).click();
  await again.keyboard.type("Unsaved");
  await Promise.all([again.waitForEvent("close"), again.close({ runBeforeUnload: true })]);
  expect(warnings).toEqual(["beforeunload"]);
});

// --- §10.7 states ---

for (const [what, op] of [["a new note", "POST /connections/{connection_id}/notes"], ["an edit", "PUT /connections/{connection_id}/notes/{note_id}"], ["an item", "POST /connections/{connection_id}/items"]]) {
  test(`§10.7 conflict: a 404 on saving ${what} says no longer connected and keeps the text`, async ({ page }) => {
    await open(page, "Sam", `${LILY}?mock_fail=9&mock_fail_status=404&mock_fail_on=${encodeURIComponent(op)}`);
    const field = what === "a new note" ? box(page) : what === "an item" ? itemsArea(page).getByLabel("Add an open item") : page.getByLabel("Your note from 14 November");
    if (what === "an edit") await page.getByRole("button", { name: "Edit note from 14 November" }).click();
    await field.fill("Copy me");
    await page.getByRole("button", { name: what === "a new note" ? "Save note" : what === "an item" ? "Add" : "Save changes", exact: true }).click();
    await expect(alertOf(page)).toContainText("You're no longer connected with Lily, so this can't be saved. Copy your text if you need it.");
    await expect(page.getByRole("button", { name: "Retry" })).toHaveCount(0);
    await expect(field).toHaveValue("Copy me");
    await field.focus();
    await page.keyboard.press("ControlOrMeta+a");
    expect(await field.evaluate((e) => { const f = e as HTMLInputElement; return f.value.slice(f.selectionStart!, f.selectionEnd!); })).toBe("Copy me");
    await expect(page.getByRole("link", { name: "Back to Connections" })).toBeVisible();
    if (what === "a new note") await shot(page, "conflict");
  });
}

test("§10.7: a note and an item that can't be opened can still be deleted", async ({ page }) => {
  await open(page, "Sam", `${LILY}?mock_journal=unreadable`);
  const note = notesArea(page).getByRole("article").first();
  await expect(note).toContainText("This note can't be opened.");
  await expect(note.getByRole("button", { name: /^Edit/ })).toHaveCount(0);
  await expect(itemsArea(page)).toContainText("This item can't be opened.");
  await expect(itemsArea(page).getByRole("checkbox")).toHaveCount(3);
  await note.getByRole("button", { name: /^Delete/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete note" }).click();
  await expect(notesArea(page)).not.toContainText("can't be opened");
  await itemsArea(page).getByRole("button", { name: /^Delete item from/ }).click();
  await expect(itemsArea(page)).not.toContainText("can't be opened");
});

test("§10.7: the journal unavailable stays in its section; loading is labelled; Retry loads it", async ({ page }) => {
  await signIn(page, "Sam", `${LILY}?mock_fail=1&mock_fail_on=${encodeURIComponent("GET /connections/{connection_id}/journal")}`);
  await expect(notesArea(page).getByRole("alert")).toContainText("We couldn't load your notes.");
  await expect(page.getByText("You: sharing · Lily: not yet")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save first catch-up" })).toBeVisible();
  await shot(page, "unavailable");
  await endButton(page).click(); // asks for the true counts again
  await expect(endDialog(page)).toContainText("Your 3 notes and 3 items about Lily, done ones included, will be deleted.");
  await page.keyboard.press("Escape");
  await expect(box(page)).toBeVisible();
  await page.clock.pauseAt(new Date("2026-11-17T11:00:00+08:00"));
  await page.reload({ waitUntil: "load" });
  const loading = page.getByRole("status", { name: "Loading your notes" });
  await expect(async () => {
    await page.clock.runFor(60);
    await expect(loading).toBeVisible({ timeout: 50 });
  }).toPass({ timeout: 10_000, intervals: [10] });
  await expect(page.getByRole("heading", { name: "Share contact details" })).toBeVisible();
});

test("§10.3: ten notes show first, and older ones come ten at a time", async ({ page }) => {
  await open(page, "Sam", `${LILY}?mock_journal=limits`);
  await expect(notesArea(page).getByRole("article")).toHaveCount(10);
  await page.getByRole("button", { name: "Show older notes" }).click();
  await expect(notesArea(page).getByRole("article")).toHaveCount(20);
  await expect(notesArea(page).getByRole("article").nth(10).getByRole("heading")).toBeFocused();
});

test("§10.8: phone order, two columns from 1024, no horizontal scroll, and long text wraps", async ({ page }, info) => {
  await open(page);
  await box(page).fill("https://example.test/" + "a".repeat(300) + " 這是一段很長的中文筆記".repeat(20));
  await save(page).click();
  await expect(notesArea(page).getByRole("article")).toHaveCount(4);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  const top = async (name: string) => (await page.getByRole("heading", { name, exact: true }).first().boundingBox())!;
  const [notes, items, person, sharing, checkIns] = [await top("Your notes"), await top("Open items"), await top("Lily"), await top("Share contact details"), await top("Did you catch up?")];
  const prepare = (await page.getByRole("button", { name: "Prepare for our next meet-up" }).boundingBox())!;
  const end = (await endButton(page).boundingBox())!;
  expect(prepare.y).toBeLessThan(notes.y);
  expect(notes.y).toBeLessThan(items.y);
  expect(sharing.y).toBeGreaterThan(person.y);
  expect(checkIns.y).toBeGreaterThan(sharing.y);
  expect(end.y).toBeGreaterThan(Math.max(items.y, checkIns.y));
  if (info.project.name === "laptop") expect(person.x).toBeGreaterThan(notes.x + 300);
  else expect(person.y).toBeGreaterThan(items.y);
  expect(await box(page).getAttribute("dir")).toBe("auto");
});

test("no third-party request and no AI wording on either screen", async ({ page, baseURL }) => {
  const foreign: string[] = [];
  page.on("request", (r) => { if (/^https?:/.test(r.url()) && !r.url().startsWith(baseURL!)) foreign.push(r.url()); });
  await open(page);
  await expect(page.locator("main")).not.toContainText(/\bAI\b|suggest people|draft/i);
  await page.goto("/connections");
  await expect(page.getByRole("heading", { name: "Who you enjoy meeting" })).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/\bAI\b/);
  expect(foreign).toEqual([]);
});

test("a person card's Report opens from the menu and sends (it used to close at once)", async ({ page }) => {
  await signIn(page, "Sam", LILY);
  await page.getByRole("button", { name: "More options for Lily" }).click();
  await page.getByRole("button", { name: "Report Lily to the admin" }).click();
  await page.getByLabel("What happened?").fill("Synthetic report");
  await page.getByRole("button", { name: "Send report to the admin" }).click();
  await toast(page, "Report sent to the admin. Lily won't be told.");
});
