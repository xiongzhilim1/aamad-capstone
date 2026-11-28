import { defineConfig, devices } from "@playwright/test";

/**
 * Live integration smoke (@integration.eng): the real frontend in live mode against the real
 * FastAPI backend, through the /api rewrite. Nothing is mocked. It does not start any server:
 *
 *   backend:  uv run python -m app.seed --reset && uv run uvicorn app.main:app --port 8000
 *   frontend: NEXT_PUBLIC_API_MODE=live BACKEND_URL=http://localhost:8000 npm run build
 *             && NEXT_PUBLIC_API_MODE=live BACKEND_URL=http://localhost:8000 npx next start -p 3000
 *   run:      DEMO_ACCESS_CODE=<code from backend/.env> npm run test:live
 *
 * The tests change shared database state, so they run one at a time on a freshly reseeded
 * database. Suggest and Summarise accept either a model answer or a fallback, so the run costs
 * nothing when the backend has no ANTHROPIC_API_KEY.
 *
 * Deployed demo (read-only: tests that write or call the model are skipped; nothing to start):
 *   LIVE_BASE_URL=https://<vercel-host> DEMO_ACCESS_CODE=<prod code> npm run test:live
 * LIVE_ALLOW_WRITES=1 runs the writing tests remotely too (only on a database you will reseed);
 * LIVE_READONLY=1 forces read-only mode on localhost.
 */
export default defineConfig({
  testDir: "./tests-live",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  // CI runners are slower than a laptop: one retry and a longer expect timeout
  // (2026-11-28, flaky "ask to join" on CI; tracked in qa.md).
  retries: process.env.CI ? 1 : 0,
  expect: { timeout: process.env.CI ? 10_000 : 5_000 },
  reporter: [["list"]],
  use: {
    baseURL: process.env.LIVE_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
    viewport: { width: 1280, height: 800 },
  },
});
