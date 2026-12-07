/**
 * The people on the landing page (ux.md §14.3): the seeded people who are listed in the
 * directory, with only public fields. Fixed copy, so a signed-out visit fetches nothing
 * (AC-044). tests/landing.spec.ts checks this list against the demo seed.
 */
export type LandingPerson = { name: string; avatar: number; stage: string; summary: string; interests: string };

export const LANDING_PEOPLE: LandingPerson[] = [
  { name: "Olivia", avatar: 3, stage: "Seasoned entrepreneur", summary: "Runs a cafe and hosts founder mornings.", interests: "community building and leadership" },
  { name: "Felix", avatar: 1, stage: "Seasoned entrepreneur", summary: "Accountant turned founder who enjoys helping first-time owners.", interests: "leadership and finance" },
  { name: "Grace", avatar: 6, stage: "Seasoned entrepreneur", summary: "Leads a social enterprise for youth jobs.", interests: "social impact and leadership" },
  { name: "Mei", avatar: 15, stage: "New entrepreneur", summary: "Opened a small bakery last year and is learning to market it.", interests: "marketing and branding" },
  { name: "Ravi", avatar: 5, stage: "Thinking of starting", summary: "Exploring an app idea for tutoring centres while still employed.", interests: "AI tools and product" },
  { name: "Sam", avatar: 2, stage: "Seasoned entrepreneur", summary: "Has run a trading company for twelve years and now mentors new owners.", interests: "sales and exports" },
  { name: "Ken", avatar: 7, stage: "New entrepreneur", summary: "Runs a phone accessories stall.", interests: "sales and marketing" },
  { name: "Lily", avatar: 8, stage: "Thinking of starting", summary: "Planning a tutoring service for low-income families.", interests: "social impact and sustainability" },
  { name: "Dee", avatar: 21, stage: "New entrepreneur", summary: "Took over a family packaging workshop.", interests: "finance and operations" },
];

/** Live seed ids (backend/app/seed.py), so the covers match the app's. Decorative only. */
export const COVER_IDS = { table: "3fd7903b-152e-573c-a1fe-beab09564100", coffee: "c1b540ab-a7ab-5b5b-88f2-68f3eaba0d90" };
