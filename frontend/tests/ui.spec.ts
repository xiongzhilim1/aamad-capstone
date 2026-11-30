import { expect, test } from "@playwright/test";
import { IDS, openList, signIn } from "./helpers";

test.describe("Discover", () => {
  test("UX-010: filter, suggest and ask to connect with the keyboard only", async ({ page }, info) => {
    test.skip(info.project.name !== "laptop", "keyboard pass is run once, at 1280");
    await signIn(page, "Mei");
    await openList(page);
    const tabTo = async (name: RegExp | string, role: "button" | "combobox" = "button") => {
      const target = page.getByRole(role, { name }).first();
      for (let i = 0; i < 80; i++) {
        await page.keyboard.press("Tab");
        if (await target.evaluate((el) => el === document.activeElement)) return target;
      }
      throw new Error(`could not reach ${name} with Tab`);
    };
    const chip = await tabTo("Seasoned entrepreneur");
    await page.keyboard.press("Enter");
    await expect(chip).toHaveAttribute("aria-pressed", "true");
    // The focus ring is the accent colour.
    expect(await chip.evaluate((el) => getComputedStyle(el).outlineColor)).toBe("rgb(194, 65, 12)");
    await page.keyboard.press("Enter");
    await tabTo(/Suggest people and circles/);
    await page.keyboard.press("Enter");
    await expect(page.getByText("Suggested by AI · you decide who to contact")).toBeVisible({ timeout: 10_000 });
    await tabTo("Ask to connect");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status").filter({ hasText: /Request sent to .+\. They'll see it in Needs your reply\./ })).toBeVisible();
    await expect(page.getByText("Requested").first()).toBeVisible();
  });

  test("UX-004: AI cards carry the label and reason; filter cards say so", async ({ page }) => {
    await signIn(page, "Mei");
    await openList(page);
    await expect(page.getByText("From your filters").first()).toBeVisible();
    await page.getByRole("button", { name: /Suggest people/ }).click();
    const reasons = page.getByText("Suggested by AI · why:");
    await expect(reasons.first()).toBeVisible({ timeout: 10_000 });
    expect(await reasons.count()).toBe(await page.locator("article").count());
  });

  test("UX-003: filters keep working while suggestions are unavailable", async ({ page }) => {
    await signIn(page, "Mei", "/discover?mock_ai=ai_unavailable");
    await openList(page);
    await page.getByRole("button", { name: /Suggest people/ }).click();
    await expect(page.getByText("Suggestions are unavailable right now. Filters still work.")).toBeVisible();
    await expect(page.getByRole("button", { name: /Suggest people/ })).toBeDisabled();
    const before = await page.locator("article").count();
    if ((page.viewportSize()?.width ?? 0) < 768) await page.getByRole("button", { name: /Filters/ }).click();
    await page.getByRole("button", { name: "Seasoned entrepreneur" }).click();
    await expect.poll(() => page.locator("article").count()).toBeLessThan(before);
  });

  test("rate limit shows the retry time in words", async ({ page }) => {
    await signIn(page, "Mei", "/discover?mock_ai=rate_limited");
    await page.getByRole("button", { name: /Suggest people/ }).click();
    await expect(page.locator("#suggest-reason")).toContainText(/Try again at \d\d:\d\d\. Filters still work\./);
    // H-007: phones show the reason once (under the Suggest bar); wider screens also show the banner.
    const banner = page.getByText("That's the limit for this hour.");
    if (test.info().project.name === "phone") await expect(banner).toBeHidden();
    else await expect(banner).toBeVisible();
  });

  test("UX-005: Private: matching fields never reach another person's card", async ({ page }) => {
    await signIn(page, "Sam");
    await openList(page);
    const mei = page.getByRole("article", { name: "Mei" });
    await expect(mei).toBeVisible();
    // Mei keeps her challenges (cash flow, pricing) Private: matching; contact details never show.
    await expect(mei).not.toContainText(/Cash flow|Pricing|@example\.test|WhatsApp/);
  });
});

test("UX-001: onboarding opens step 4 on Not listed with a consequence summary", async ({ page }) => {
  await signIn(page, "Tom");
  await expect(page).toHaveURL(/onboarding\/1/);
  await page.goto("/onboarding/4");
  await expect(page.getByRole("radio", { name: /Not listed/ })).toBeChecked();
  await expect(page.getByText("If you stay not listed")).toBeVisible();
});

test("UX-002: the assistant draft is labelled and the help names the admin and facilitators", async ({ page }) => {
  await signIn(page, "Tom", "/onboarding/3");
  await page.getByLabel(/Tell us about your business/).fill("I sell tea online and want to find customers. My church helped me start.");
  await page.getByRole("button", { name: "Summarise" }).click();
  await expect(page.getByRole("heading", { name: "Draft, not saved yet" })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText(/can be seen by the admin and by the facilitators of circles you belong to/).first()).toBeVisible();
});

test("UX-007: contact sharing shows both sides", async ({ page }) => {
  await signIn(page, "Sam", `/connections/${IDS.samLily}`);
  await expect(page.getByText("You: sharing · Lily: not yet")).toBeVisible();
  await expect(page.getByText("Once seen, details can't be unseen.", { exact: false })).toBeVisible();
});

test("UX-013: an unregistered person can claim, and sees no names while waiting", async ({ page }) => {
  await signIn(page, "Ken", `/events/${IDS.coffee}`);
  await page.getByRole("button", { name: "I was there" }).click();
  await page.getByRole("button", { name: "Ask the host to confirm" }).click();
  await expect(page.getByText("Waiting for the host to confirm.")).toBeVisible();
  await expect(page.getByText(/Mei|Nina/)).toHaveCount(0);
});

test("unpublished events are not found", async ({ page }) => {
  await signIn(page, "Mei", `/events/${IDS.pricing}`);
  await expect(page.getByRole("heading", { name: "We couldn't find that page" })).toBeVisible();
});

test("UX-014: host attendance shows claims, code-joined list and code controls", async ({ page }) => {
  await signIn(page, "Olivia", `/host/events/${IDS.coffee}`);
  await page.getByRole("tab", { name: "Attendance" }).click();
  for (const heading of ["Claims", "Registered and confirmed", "Joined by code", "Event code"]) {
    await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
  }
  await page.getByRole("button", { name: "Rotate code" }).click();
  await expect(page.getByRole("button", { name: "Copy" })).toBeVisible();
});

test("UX-009: admin approves from the queue and the decision stays visible", async ({ page }) => {
  await signIn(page, "Ada (Admin)", "/admin");
  await page.getByRole("button", { name: "Approve and publish" }).click();
  await expect(page.getByText("Approved, now published")).toBeVisible();
});

test("community circles are labelled and filterable", async ({ page }) => {
  await signIn(page, "Mei", "/circles");
  await page.getByRole("button", { name: "Community circles" }).click();
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByText("Community: Filipino")).toBeVisible();
});

test.describe("Facilitators are members of their circle (operator decision 2026-11-21)", () => {
  test("the facilitator sees a chip, no join or leave, and is labelled in the member list", async ({ page }) => {
    await signIn(page, "Felix", `/circles/${IDS.table}`);
    await expect(page.getByRole("heading", { level: 1, name: "Founders' Table" })).toBeVisible();
    await expect(page.getByText("You facilitate this circle")).toBeVisible();
    for (const name of ["Ask to join", "Join circle", "Leave circle", "Withdraw request"]) {
      await expect(page.getByRole("button", { name })).toHaveCount(0);
    }
    await expect(page.getByText("3 members")).toBeVisible();
    const members = page.locator("section[aria-labelledby=members]");
    // The facilitator entry is a label, not a button: it never opens the Private: matching viewer.
    await expect(members.getByText("Felix · Facilitator")).toBeVisible();
    await expect(members.getByRole("button", { name: /Felix/ })).toHaveCount(0);
    await members.getByRole("button", { name: "Sam" }).click();
    await expect(page.getByRole("dialog", { name: /Sam: Private: matching fields/ })).toBeVisible();
    // The facilitator is never their own applicant.
    await expect(page.getByRole("tab", { name: /Applicants/ })).toContainText("1");
  });

  test("the facilitator's circle card says so and offers no join", async ({ page }) => {
    await signIn(page, "Felix", "/circles");
    const card = page.getByRole("article", { name: "Founders' Table" });
    await expect(card.getByText("You facilitate this")).toBeVisible();
    await expect(card.getByText("3 members")).toBeVisible();
    await expect(card.getByRole("button", { name: /join/i })).toHaveCount(0);
  });

  test("H-011: the admin who manages but isn't a member sees no join, a quiet line, and Applicants and Settings", async ({ page }) => {
    await signIn(page, "Ada (Admin)", `/circles/${IDS.table}`);
    await expect(page.getByRole("heading", { level: 1, name: "Founders' Table" })).toBeVisible();
    await expect(page.getByText("You manage this circle as the admin.")).toBeVisible();
    for (const name of ["Ask to join", "Join circle", "Leave circle", "Withdraw request"]) {
      await expect(page.getByRole("button", { name })).toHaveCount(0);
    }
    await expect(page.getByText("You facilitate this circle")).toHaveCount(0);
    await expect(page.getByRole("tab", { name: /Applicants/ })).toContainText("1");
    await expect(page.getByRole("tab", { name: "Settings" })).toBeVisible();
  });

  test("H-011: a non-member participant still sees Ask to join and no admin line", async ({ page }) => {
    await signIn(page, "Ken", `/circles/${IDS.table}`);
    await expect(page.getByRole("heading", { level: 1, name: "Founders' Table" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Ask to join" })).toBeVisible();
    await expect(page.getByText("You manage this circle as the admin.")).toHaveCount(0);
    await expect(page.getByRole("tab")).toHaveCount(0);
  });

  test("a member sees the facilitator labelled in the member list", async ({ page }) => {
    await signIn(page, "Mei", `/circles/${IDS.table}`);
    const members = page.locator("section[aria-labelledby=members]");
    await expect(members.getByText("Felix · Facilitator")).toBeVisible();
    await expect(members.getByText("Sam", { exact: true })).toBeVisible();
    await expect(page.getByText("You're a member")).toBeVisible();
    await expect(page.getByRole("button", { name: "Leave circle" })).toBeVisible();
  });
});
