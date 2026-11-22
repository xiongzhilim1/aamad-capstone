import { expect, test } from "@playwright/test";

// SEC-005: every response Next.js serves (pages and assets) carries the hardening headers.
// /api/* is proxied to FastAPI and returns the backend's own headers: Next.js does not apply
// headers() to external rewrites, so the backend or the host must set them there.
const EXPECTED: Record<string, RegExp> = {
  "x-frame-options": /^DENY$/,
  "x-content-type-options": /^nosniff$/,
  "referrer-policy": /^strict-origin-when-cross-origin$/,
  "permissions-policy": /camera=\(\).*microphone=\(\).*geolocation=\(\)/,
  "content-security-policy": /frame-ancestors 'none'/,
};

for (const path of ["/login", "/discover", "/favicon.ico"]) {
  test(`SEC-005: security headers on ${path}`, async ({ request }) => {
    const res = await request.get(path, { failOnStatusCode: false, maxRedirects: 0 });
    const headers = res.headers();
    for (const [name, pattern] of Object.entries(EXPECTED)) {
      expect(headers[name], `${name} on ${path}`).toMatch(pattern);
    }
  });
}

test("SEC-005: the /api/* rewrite still reaches the backend", async ({ request }) => {
  // Mock-mode runs need no backend; only check the proxy when one is listening.
  const res = await request.get("/api/healthz", { failOnStatusCode: false });
  test.skip(res.status() >= 500, "no backend on BACKEND_URL");
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual({ status: "ok" });
});

test("SEC-005: the CSP does not block the app (no console CSP violations on sign-in)", async ({ page }) => {
  const violations: string[] = [];
  page.on("console", (msg) => {
    if (/Content Security Policy/i.test(msg.text())) violations.push(msg.text());
  });
  await page.goto("/login");
  await page.getByLabel("Demo access code").fill("demo");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Continue as / }).first()).toBeVisible();
  expect(violations).toEqual([]);
});
