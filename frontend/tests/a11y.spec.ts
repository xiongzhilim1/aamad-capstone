import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { IDS, openList, signIn } from "./helpers";

/**
 * Automated accessibility scan (@qa.eng, operator-approved 2026-11-22). axe-core with the WCAG 2.0 / 2.1
 * A and AA rule tags, on the main screens per persona, against the mocked API, at 375, 768 and 1280.
 *
 * The gate fails on any `serious` or `critical` violation. `minor` and `moderate` ones are recorded
 * (test attachment plus `test-results/a11y/*.json`) and reported in qa.md, but do not fail the run.
 * Scans cover the whole document, including open sheets and dialogs.
 */

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
const BLOCKING = new Set(["serious", "critical"]);
const OUT = join(__dirname, "..", "test-results", "a11y");

/**
 * Known open defects, logged in qa.md with owner @frontend.eng. Listed violations are reported but
 * not failed, so the gate stays meaningful for every other screen. Remove the entry once fixed.
 */
const KNOWN: Record<string, { rules: string[]; defect: string }> = {
};

type Act = (p: Page) => Promise<void>;
type Case = { name: string; persona?: string; path: string; act?: Act };

const tab = (name: string): Act => async (p) => {
  await p.getByRole("tab", { name, exact: false }).first().click();
  await expect(p.getByRole("tab", { name, exact: false }).first()).toHaveAttribute("aria-selected", "true");
};

const cases: Case[] = [
  // Sign-in, both steps (no session).
  { name: "login-code", path: "/login" },
  { name: "login-persona", path: "/login", act: async (p) => {
    await p.getByLabel("Demo access code").fill("demo");
    await p.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(p.getByRole("button", { name: "Continue as Mei", exact: true })).toBeVisible();
  } },
  // Onboarding, every step.
  ...[1, 2, 3, 4].map((n) => ({ name: `onboarding-${n}`, persona: "Tom", path: `/onboarding/${n}` })),
  { name: "onboarding-3-draft", persona: "Tom", path: "/onboarding/3", act: async (p) => {
    await p.getByLabel(/Tell us about your business/).fill("I sell tea online and want to find customers.");
    await p.getByRole("button", { name: "Summarise" }).click();
    await expect(p.getByRole("heading", { name: "Draft, not saved yet" })).toBeVisible({ timeout: 10_000 });
  } },
  // Discover, including the AI states.
  { name: "discover", persona: "Mei", path: "/discover" },
  { name: "discover-ai", persona: "Mei", path: "/discover", act: async (p) => {
    await p.getByRole("button", { name: /Suggest people/ }).click();
    await p.clock.runFor(3000);
    await expect(p.getByText("Suggested by AI · you decide who to contact")).toBeVisible({ timeout: 10_000 });
  } },
  { name: "discover-slow", persona: "Mei", path: "/discover?mock_ai=slow", act: async (p) => {
    await p.getByRole("button", { name: /Suggest people/ }).click();
    await p.clock.fastForward(5500);
    await expect(p.getByText("Still looking. This can take up to 15 seconds.")).toBeVisible();
  } },
  { name: "discover-unavailable", persona: "Mei", path: "/discover?mock_ai=ai_unavailable", act: async (p) => {
    await p.getByRole("button", { name: /Suggest people/ }).click();
    await expect(p.locator("#suggest-reason")).toBeVisible();
  } },
  { name: "discover-timeout", persona: "Mei", path: "/discover?mock_ai=ai_timeout", act: async (p) => {
    await p.getByRole("button", { name: /Suggest people/ }).click();
    await expect(p.getByText("Suggestions didn't work this time.")).toBeVisible({ timeout: 10_000 });
  } },
  { name: "discover-rate-limited", persona: "Mei", path: "/discover?mock_ai=rate_limited", act: async (p) => {
    await p.getByRole("button", { name: /Suggest people/ }).click();
    await expect(p.locator("#suggest-reason")).toContainText(/Try again at/);
  } },
  { name: "discover-no-candidates", persona: "Mei", path: "/discover?mock_ai=no_candidates", act: async (p) => {
    await p.getByRole("button", { name: /Suggest people/ }).click();
    await expect(p.getByText("No suggestions yet.")).toBeVisible({ timeout: 10_000 });
  } },
  // ux.md §14: the landing page, signed out.
  { name: "landing", path: "/" },
  { name: "discover-list", persona: "Mei", path: "/discover", act: openList },
  // ux.md §13: the filter sheet, "More filters" from tablets up, "Filters" on phones.
  { name: "discover-filters-sheet", persona: "Mei", path: "/discover", act: async (p) => {
    await p.getByRole("button", { name: /^(More filters|Filters) \(/ }).click();
    await p.getByRole("dialog").waitFor();
  } },
  { name: "discover-list-ai", persona: "Mei", path: "/discover", act: async (p) => {
    await openList(p);
    await p.getByRole("button", { name: /Suggest people/ }).click();
    await p.clock.runFor(3000);
    await expect(p.getByText("Suggested by AI · you decide who to contact")).toBeVisible({ timeout: 10_000 });
  } },
  { name: "discover-list-slow", persona: "Mei", path: "/discover?mock_ai=slow", act: async (p) => {
    await openList(p);
    await p.getByRole("button", { name: /Suggest people/ }).click();
    await p.clock.fastForward(5500);
    await expect(p.getByText("Still looking. This can take up to 15 seconds.")).toBeVisible();
  } },
  { name: "discover-list-unavailable", persona: "Mei", path: "/discover?mock_ai=ai_unavailable", act: async (p) => {
    await openList(p);
    await p.getByRole("button", { name: /Suggest people/ }).click();
    await expect(p.locator("#suggest-reason")).toBeVisible();
  } },
  { name: "discover-list-timeout", persona: "Mei", path: "/discover?mock_ai=ai_timeout", act: async (p) => {
    await openList(p);
    await p.getByRole("button", { name: /Suggest people/ }).click();
    await expect(p.getByText("Suggestions didn't work this time.")).toBeVisible({ timeout: 10_000 });
  } },
  { name: "discover-list-rate-limited", persona: "Mei", path: "/discover?mock_ai=rate_limited", act: async (p) => {
    await openList(p);
    await p.getByRole("button", { name: /Suggest people/ }).click();
    await expect(p.locator("#suggest-reason")).toContainText(/Try again at/);
  } },
  { name: "discover-list-no-candidates", persona: "Mei", path: "/discover?mock_ai=no_candidates", act: async (p) => {
    await openList(p);
    await p.getByRole("button", { name: /Suggest people/ }).click();
    await expect(p.getByText("No suggestions yet.")).toBeVisible({ timeout: 10_000 });
  } },
  // One at a time (ux.md §12, UX-061): every kind of card, the rows, the end and the failures.
  { name: "discover-one-everyone", persona: "Mei", path: "/discover", act: async (p) => {
    await p.getByRole("button", { name: /Suggest people/ }).click();
    await p.clock.runFor(3000);
    await p.getByRole("button", { name: "Not now" }).click();
    await p.getByRole("button", { name: /^See everyone/ }).click();
    for (const row of ["people", "circles", "events"]) await p.getByRole("button", { name: `About ${row}` }).click();
    await expect(p.getByText(/^One to one\./)).toBeVisible();
  } },
  { name: "discover-one-circle", persona: "Mei", path: "/discover", act: async (p) => {
    await p.getByRole("button", { name: /^See everyone/ }).click();
    await p.getByRole("button", { name: "Filipino Founders in Hong Kong" }).click();
    await expect(p.getByText("Community: Filipino")).toBeVisible();
  } },
  { name: "discover-one-event", persona: "Mei", path: "/discover", act: async (p) => {
    await p.getByRole("button", { name: /^See everyone/ }).click();
    await p.getByRole("button", { name: "Founders' Table Open Evening" }).click();
    await expect(p.getByText("From the events list · not from AI")).toBeVisible();
  } },
  { name: "discover-one-end", persona: "Mei", path: "/discover", act: async (p) => {
    await p.getByRole("button", { name: "Not now" }).click();
    await p.getByRole("button", { name: /^See everyone/ }).click();
    await p.getByRole("button", { name: "Founders' Table Open Evening" }).click();
    await p.getByRole("button", { name: "Next", exact: true }).click();
    await expect(p.getByRole("button", { name: "Bring back 1 you set aside" })).toBeVisible();
  } },
  { name: "discover-one-failed", persona: "Mei", path: "/discover?mock_fail=9&mock_fail_on=GET%20%2Fdiscover", act: async (p) => {
    await expect(p.getByText("We couldn't load people and circles.")).toBeVisible();
  } },
  { name: "discover-one-events-failed", persona: "Mei", path: "/discover?mock_fail=9&mock_fail_on=GET%20%2Fevents", act: async (p) => {
    await p.getByRole("button", { name: /^See everyone/ }).click();
    await expect(p.getByText("We couldn't load events.")).toBeVisible();
  } },
  // Profile, with the assistant draft and fallback.
  { name: "profile", persona: "Mei", path: "/me/profile" },
  { name: "profile-draft", persona: "Mei", path: "/me/profile", act: async (p) => {
    await p.getByLabel("Tell us about your business, in your own words").fill("I run a small bakery and want to learn marketing.");
    await p.getByRole("button", { name: "Summarise", exact: true }).click();
    await expect(p.getByRole("heading", { name: "Draft, not saved yet" })).toBeVisible({ timeout: 10_000 });
  } },
  { name: "profile-fallback", persona: "Mei", path: "/me/profile?mock_ai=ai_unavailable", act: async (p) => {
    await p.getByLabel("Tell us about your business, in your own words").fill("I run a small bakery and want to learn marketing.");
    await p.getByRole("button", { name: "Summarise", exact: true }).click();
    await expect(p.getByRole("heading", { name: "Pick your tags by hand" })).toBeVisible({ timeout: 10_000 });
  } },
  // Connections.
  { name: "connections", persona: "Mei", path: "/connections" },
  { name: "connection-page", persona: "Sam", path: `/connections/${IDS.samLily}` },
  // Relationship journal (ux.md §10, UX-044).
  { name: "journal-list", persona: "Sam", path: "/connections", act: async (p) => {
    await expect(p.getByText("Your average rating")).toBeVisible();
  } },
  { name: "journal-past-open", persona: "Sam", path: "/connections", act: async (p) => {
    await p.getByRole("button", { name: /^Show notes/ }).click();
    await expect(p.getByRole("button", { name: "Delete all my notes about Grace" })).toBeVisible();
  } },
  { name: "journal-export", persona: "Sam", path: "/connections", act: async (p) => {
    await p.getByRole("button", { name: "Export my journal" }).click();
    await p.getByLabel("I understand").check();
  } },
  { name: "journal-export-empty", persona: "Mei", path: "/connections", act: async (p) => {
    await p.getByRole("button", { name: "Export my journal" }).click();
    await expect(p.getByText("There's nothing to export yet.")).toBeVisible();
  } },
  { name: "journal-prep", persona: "Sam", path: `/connections/${IDS.samLily}`, act: async (p) => {
    await p.getByRole("button", { name: "Prepare for our next meet-up" }).click();
    await expect(p.getByText(/^Put together from/)).toBeVisible();
  } },
  { name: "journal-writing", persona: "Lily", path: `/connections/${IDS.samLily}`, act: async (p) => {
    await p.getByLabel("What do you want to remember?").fill("x".repeat(4001));
    await p.getByRole("button", { name: /^Edit note/ }).click();
    await p.getByRole("button", { name: /^Edit item/ }).click();
    await p.getByRole("button", { name: /^Edit item|^Delete note|Save changes/ }).first().waitFor();
  } },
  { name: "journal-done-and-unreadable", persona: "Sam", path: `/connections/${IDS.samLily}?mock_journal=unreadable`, act: async (p) => {
    await expect(p.getByText("This note can't be opened.")).toBeVisible();
  } },
  { name: "journal-save-failed", persona: "Sam", path: `/connections/${IDS.samLily}?mock_fail=1`, act: async (p) => {
    await p.getByLabel("What do you want to remember?").fill("Kept");
    await p.getByRole("button", { name: "Save note" }).click();
    await expect(p.getByText("Couldn't save your note. Your text is still here.")).toBeVisible();
  } },
  { name: "journal-conflict", persona: "Sam", path: `/connections/${IDS.samLily}?mock_fail=1&mock_fail_status=404`, act: async (p) => {
    await p.getByLabel("What do you want to remember?").fill("Kept");
    await p.getByRole("button", { name: "Save note" }).click();
    await expect(p.getByText(/^You're no longer connected with Lily/)).toBeVisible();
  } },
  { name: "catch-up-form", persona: "Sam", path: `/connections/${IDS.samLily}`, act: async (p) => {
    await p.getByRole("button", { name: "Log a catch-up" }).click();
    await p.getByLabel("When did you meet?").fill("2026-11-18");
    await expect(p.getByText("Choose today or an earlier date.")).toBeVisible();
  } },
  { name: "catch-up-saved", persona: "Lily", path: `/connections/${IDS.samLily}`, act: async (p) => {
    await p.getByRole("button", { name: "Log a catch-up" }).click();
    await p.getByRole("button", { name: "Save catch-up" }).click();
    await expect(p.getByText("Want to note something down?")).toBeVisible();
  } },
  { name: "journal-end-dialog", persona: "Sam", path: `/connections/${IDS.samLily}`, act: async (p) => {
    await p.getByRole("button", { name: "End this connection" }).click();
    await expect(p.getByRole("dialog", { name: "End your connection with Lily?" })).toBeVisible();
  } },
  { name: "journal-delete-dialog", persona: "Sam", path: `/connections/${IDS.samLily}`, act: async (p) => {
    await p.getByRole("button", { name: "Delete note from 14 November" }).click();
    await expect(p.getByRole("dialog", { name: "Delete this note?" })).toBeVisible();
  } },
  { name: "journal-leave-dialog", persona: "Sam", path: `/connections/${IDS.samLily}`, act: async (p) => {
    await p.getByLabel("What do you want to remember?").fill("Unsaved");
    await p.getByRole("main").getByRole("link", { name: "Connections" }).click();
    await expect(p.getByRole("dialog", { name: "Leave without saving this note?" })).toBeVisible();
  } },
  { name: "journal-blocked", persona: "Sam", path: `/connections/${IDS.samLily}`, act: async (p) => {
    await p.getByRole("button", { name: "More options for Lily" }).click();
    await p.getByRole("button", { name: "Block Lily" }).click();
    await p.getByRole("dialog", { name: "Block Lily?" }).getByRole("button", { name: "Block Lily" }).click();
    await expect(p.getByText(/^You blocked Lily/)).toBeVisible();
  } },
  // Circles.
  { name: "circles", persona: "Mei", path: "/circles" },
  { name: "circle-member", persona: "Mei", path: `/circles/${IDS.table}` },
  { name: "circle-nonmember", persona: "Ken", path: `/circles/${IDS.table}` },
  { name: "circle-facilitator", persona: "Felix", path: `/circles/${IDS.table}` },
  { name: "circle-facilitator-matching", persona: "Felix", path: `/circles/${IDS.table}`, act: async (p) => {
    await p.locator("section[aria-labelledby=members]").getByRole("button", { name: "Sam" }).click();
    await expect(p.getByRole("dialog", { name: /Sam: Private: matching fields/ })).toBeVisible();
  } },
  { name: "circle-facilitator-applicants", persona: "Felix", path: `/circles/${IDS.table}`, act: tab("Applicants") },
  { name: "circle-admin", persona: "Ada (Admin)", path: `/circles/${IDS.table}` },
  { name: "circle-admin-settings", persona: "Ada (Admin)", path: `/circles/${IDS.table}`, act: tab("Settings") },
  { name: "circles-admin", persona: "Ada (Admin)", path: "/circles" },
  { name: "circle-new", persona: "Ada (Admin)", path: "/circles/new" },
  { name: "circle-new-picker", persona: "Ada (Admin)", path: "/circles/new", act: async (p) => {
    await p.getByRole("button", { name: "Choose a facilitator" }).click();
    await expect(p.getByRole("dialog", { name: "Choose a facilitator" }).getByRole("listitem").first()).toBeVisible();
  } },
  { name: "circle-new-refused", persona: "Mei", path: "/circles/new" },
  // Events.
  { name: "events", persona: "Mei", path: "/events" },
  { name: "event-attendee", persona: "Mei", path: `/events/${IDS.coffee}` },
  { name: "event-unconfirmed", persona: "Ken", path: `/events/${IDS.coffee}` },
  { name: "event-was-there-sheet", persona: "Ken", path: `/events/${IDS.coffee}`, act: async (p) => {
    await p.getByRole("button", { name: "I was there" }).click();
    await expect(p.getByRole("dialog", { name: "I was there" })).toBeVisible();
  } },
  { name: "event-not-found", persona: "Mei", path: `/events/${IDS.pricing}` },
  // Host tools.
  { name: "host", persona: "Olivia", path: "/host" },
  { name: "host-new-event", persona: "Olivia", path: "/host/events/new" },
  { name: "host-event", persona: "Olivia", path: `/host/events/${IDS.coffee}` },
  { name: "host-attendance", persona: "Olivia", path: `/host/events/${IDS.coffee}`, act: tab("Attendance") },
  { name: "host-cohosts", persona: "Olivia", path: `/host/events/${IDS.coffee}`, act: tab("Co-hosts") },
  // Admin, every tab.
  { name: "admin-queue", persona: "Ada (Admin)", path: "/admin" },
  ...["Reports", "Venues", "Roles", "Staff access log", "Metrics"].map((t) => ({
    name: `admin-${t.toLowerCase().replace(/ /g, "-")}`, persona: "Ada (Admin)", path: "/admin", act: tab(t),
  })),
  { name: "admin-refused", persona: "Mei", path: "/admin" },
];

for (const c of cases) {
  test(`a11y: ${c.name}`, async ({ page }, info) => {
    if (c.persona) {
      await signIn(page, c.persona, c.path);
    } else {
      await page.clock.install({ time: new Date("2026-11-17T10:00:00+08:00") });
      await page.goto(`${c.path}?mock_reset=1`);
      await page.locator("main").first().waitFor();
    }
    await page.waitForLoadState("networkidle");
    await page.clock.runFor(1500);
    if (c.act) await c.act(page);
    await page.clock.runFor(500);

    const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    // "Incomplete" = axe could not decide (e.g. text over a backdrop); a human checks these.
    const incomplete = result.incomplete.map((v) => ({
      id: v.id, impact: v.impact,
      nodes: v.nodes.map((n) => ({ target: n.target.join(" "), message: [...n.any, ...n.all].map((x) => x.message).join("; ").slice(0, 200) })),
    }));
    const violations = result.violations.map((v) => ({
      id: v.id, impact: v.impact, help: v.help, helpUrl: v.helpUrl, tags: v.tags.filter((t) => t.startsWith("wcag")),
      nodes: v.nodes.map((n) => ({ target: n.target.join(" "), summary: n.failureSummary, html: n.html.slice(0, 200) })),
    }));
    mkdirSync(OUT, { recursive: true });
    const report = { case: c.name, persona: c.persona ?? null, path: c.path, project: info.project.name, url: page.url(), violations, incomplete };
    writeFileSync(join(OUT, `${info.project.name}--${c.name}.json`), JSON.stringify(report, null, 2));
    await info.attach("axe-violations.json", { body: JSON.stringify(report, null, 2), contentType: "application/json" });

    const known = KNOWN[c.name];
    for (const v of violations.filter((x) => known?.rules.includes(x.id))) {
      info.annotations.push({ type: "known-defect", description: `${known!.defect}: ${v.impact} ${v.id} (${v.nodes.length} nodes)` });
    }
    const blocking = violations.filter((v) => BLOCKING.has(v.impact ?? "") && !known?.rules.includes(v.id));
    expect(blocking.map((v) => `${v.impact}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target}`)).toEqual([]);
  });
}
