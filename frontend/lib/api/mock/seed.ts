import type { S } from "../types";

/**
 * Synthetic mock data. It mirrors backend/app/seed.py (13 personas, 3 circles, 4 events,
 * 2 venues) so the screens look the same after integration. Every record is made up.
 * One deliberate difference: Tom has not finished onboarding here, so the onboarding
 * entry can be shown (the backend seed marks every persona as onboarded).
 */

export type FieldValues = {
  looking_for?: S["LookingFor"][];
  interests?: S["Interest"][];
  challenges?: S["Challenge"][];
  industry?: S["Industry"] | null;
  summary?: string | null;
  area?: S["Area"] | null;
  meeting_mode?: S["MeetingMode"] | null;
  time_windows?: S["TimeWindow"][];
  faith_context?: string | null;
};

export interface MockUser {
  id: string;
  display_name: string;
  avatar: number | null;
  stage: S["Stage"];
  is_admin: boolean;
  is_organiser: boolean;
  blurb: string;
  listed: boolean;
  onboarding_completed: boolean;
  faith_matching_opt_in: boolean;
  fields: FieldValues;
  visibility: Partial<Record<S["ProfileField"], S["Visibility"]>>;
  contact: S["ContactDetails"];
  updated_at: string;
}

export interface MockCircle {
  id: string;
  name: string;
  purpose: string;
  tags: (S["Interest"] | S["Challenge"])[];
  admission_policy: S["AdmissionPolicy"];
  member_list_visibility: S["MemberListVisibility"];
  meeting_mode: S["MeetingMode"] | null;
  area: S["Area"] | null;
  faith_tagged: boolean;
  faith_context_label: string | null;
  community_tagged: boolean;
  community_label: string | null;
  facilitators: string[];
  members: string[];
  applicants: { user_id: string; applied_at: string }[];
}

export interface MockAttendance {
  status: S["AttendanceStatus"];
  source: S["AttendanceSource"] | null;
  updated_at: string;
  claim_id?: string;
  claimed_at?: string;
}

export interface MockEvent {
  id: string;
  organiser: string;
  co_hosts: string[];
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string;
  timezone: string;
  mode: S["EventMode"];
  state: S["EventState"];
  venue_id: string | null;
  venue_text: string | null;
  capacity: number | null;
  price_amount: string | null;
  price_currency: string | null;
  includes: string | null;
  circle_id: string | null;
  added_after_event: boolean;
  approvals: { admin: string; decided_at: string; decision: S["Decision"]; reason: string | null }[];
  registrations: { user_id: string; at: string }[];
  attendance: Record<string, MockAttendance>;
  reconnect: string[];
  code: { value: string; active: boolean; valid_until: string } | null;
  attempts: Record<string, string[]>;
}

export interface MockDb {
  version: number;
  session: { demo_access: boolean; user_id: string | null };
  users: Record<string, MockUser>;
  blocks: { blocker: string; blocked: string; created_at: string }[];
  requests: {
    id: string;
    sender: string;
    recipient: string;
    status: "pending" | "accepted" | "declined" | "withdrawn";
    created_at: string;
  }[];
  connections: {
    id: string;
    a: string;
    b: string;
    connected_at: string;
    /** Null while active (CR-021). */
    ended_at: string | null;
    shares: string[];
    /** Each person's own log; the API sends only the reader's (CR-029). */
    catch_ups: { id: string; author: string; on_date: string | null; rating: number | null }[];
  }[];
  /** Which journal rows are gone or ticked. Never any text: that stays in memory (mock/journal.ts). */
  journal: { deleted: string[]; done: Record<string, string | null> };
  circles: MockCircle[];
  venues: S["Venue"][];
  events: MockEvent[];
  reports: { id: string; reporter: string; subject: string; reason: string; created_at: string }[];
  accessLog: S["AccessLogEntry"][];
  drafts: Record<string, { draft: S["ProfileDraft"]; source_text: string }>;
  ai: {
    suggest: Record<string, string[]>;
    assist: Record<string, string[]>;
    calls: number;
    fallbacks: number;
    accepted: number;
    discarded: number;
  };
}

export const DB_VERSION = 6;
export const MOCK_ACCESS_CODE = "demo";
export const SEED_EVENT_CODE = "CAFE42";

/** Readable, stable ids in UUID form. */
const id = (group: number, n: number) =>
  `00000000-0000-4000-8${group.toString().padStart(3, "0")}-${n.toString().padStart(12, "0")}`;

export const U = {
  ada: id(1, 1), olivia: id(1, 2), chris: id(1, 3), felix: id(1, 4), grace: id(1, 5),
  mei: id(1, 6), ravi: id(1, 7), sam: id(1, 8), nina: id(1, 9), ken: id(1, 10),
  lily: id(1, 11), tom: id(1, 12), dee: id(1, 13),
} as const;
export const C = { table: id(2, 1), faith: id(2, 2), community: id(2, 3) } as const;
export const E = { coffee: id(3, 1), pricing: id(3, 2), evening: id(3, 3), draft: id(3, 4) } as const;
export const V = { cafe: id(4, 1), hall: id(4, 2) } as const;

type PersonSeed = [
  key: keyof typeof U,
  name: string,
  stage: S["Stage"],
  flags: { admin?: boolean; organiser?: boolean; listed?: boolean; faith?: boolean },
  blurb: string,
  fields: FieldValues,
  matchingOnly: S["ProfileField"][],
];

const PEOPLE: PersonSeed[] = [
  ["ada", "Ada (Admin)", "seasoned", { admin: true },
    "Admin: approves events, sees reports, venues, roles and metrics.",
    { interests: ["community_building"] }, []],
  ["olivia", "Olivia", "seasoned", { organiser: true, listed: true },
    "Organiser: runs the coffee morning and has an event waiting for approval.",
    { interests: ["community_building", "leadership"], industry: "food_beverage", looking_for: ["collaborators"],
      area: "hong_kong_island", meeting_mode: "in_person", summary: "Runs a cafe and hosts founder mornings." }, []],
  ["chris", "Chris", "new", {},
    "Co-host of the coffee morning. Not listed in the directory.",
    { interests: ["operations"], industry: "food_beverage" }, []],
  ["felix", "Felix", "seasoned", { listed: true },
    "Facilitator of Founders' Table; has one applicant to review.",
    { interests: ["leadership", "finance"], looking_for: ["mentee", "peer_support"], industry: "professional_services",
      area: "kowloon", meeting_mode: "either",
      summary: "Accountant turned founder who enjoys helping first-time owners." }, []],
  ["grace", "Grace", "seasoned", { listed: true, faith: true },
    "Facilitator of the faith-tagged circle. Faith is public and opted in to matching.",
    { interests: ["social_impact", "leadership"], looking_for: ["fellowship", "mentee"], industry: "nonprofit_social",
      area: "hong_kong_island", meeting_mode: "in_person", faith_context: "Christian",
      summary: "Leads a social enterprise for youth jobs." }, []],
  ["mei", "Mei", "new", { listed: true },
    "New founder. Attended the coffee morning and opted in to reconnect. Keeps her challenges Private: matching. Has blocked Ken.",
    { interests: ["marketing", "branding"], challenges: ["cash_flow", "pricing"], looking_for: ["peer_support", "mentor"],
      industry: "food_beverage", area: "kowloon", meeting_mode: "in_person", time_windows: ["weekday_evening"],
      summary: "Opened a small bakery last year and is learning to market it." }, ["challenges"]],
  ["ravi", "Ravi", "aspiring", { listed: true },
    "Thinking of starting. Has asked Mei to connect and applied to Founders' Table.",
    { interests: ["ai_tools", "product"], challenges: ["validating_idea"], looking_for: ["mentor", "learning_group"],
      industry: "technology", area: "new_territories", meeting_mode: "online",
      summary: "Exploring an app idea for tutoring centres while still employed." }, []],
  ["sam", "Sam", "seasoned", { listed: true },
    "Seasoned founder. Connected with Lily; Sam shares contacts, Lily not yet.",
    { interests: ["sales", "exports"], challenges: ["hiring_team"], looking_for: ["peer_support", "mentee"],
      industry: "logistics_trade", area: "kowloon", meeting_mode: "either", time_windows: ["weekday_daytime"],
      summary: "Has run a trading company for twelve years and now mentors new owners." }, []],
  ["nina", "Nina", "new", {},
    "Not in the directory, but attended the coffee morning and opted in to reconnect.",
    { interests: ["ecommerce", "marketing"], challenges: ["finding_customers"], looking_for: ["accountability_partner"],
      industry: "retail", area: "hong_kong_island", meeting_mode: "either",
      summary: "Sells handmade stationery online." }, []],
  ["ken", "Ken", "new", { listed: true },
    "Listed in the directory. Blocked by Mei, and reported once.",
    { interests: ["sales", "marketing"], challenges: ["finding_customers"], looking_for: ["customer_intros"],
      industry: "retail", area: "kowloon", meeting_mode: "in_person", summary: "Runs a phone accessories stall." }, []],
  ["lily", "Lily", "aspiring", { listed: true, faith: true },
    "Thinking of starting. Faith opted in to matching; member of the faith-tagged circle.",
    { interests: ["social_impact", "sustainability"], challenges: ["validating_idea"], looking_for: ["fellowship", "mentor"],
      industry: "education", area: "hong_kong_island", meeting_mode: "in_person", faith_context: "Christian",
      summary: "Planning a tutoring service for low-income families." }, ["faith_context"]],
  ["tom", "Tom", "aspiring", {},
    "Registered for the coffee morning but did not attend. Not listed. Has not finished the guided start.",
    { interests: ["product"] }, []],
  ["dee", "Dee", "new", { listed: true },
    "Sent Sam a request that was declined (Dee still sees it as sent).",
    { interests: ["finance", "operations"], challenges: ["cash_flow", "scaling_operations"], looking_for: ["mentor"],
      industry: "manufacturing", area: "new_territories", meeting_mode: "online",
      summary: "Took over a family packaging workshop." }, []],
];

/** Same fixed arbitrary order as backend/app/seed.py (MN-025): by position, never by a field. */
const AVATARS = [22, 3, 10, 1, 6, 15, 5, 2, 24, 7, 8, 23, 21];

const DAY = 86_400_000;

export function seedDb(nowMs: number): MockDb {
  const at = (days: number, hours = 0) => new Date(nowMs + days * DAY + hours * 3_600_000).toISOString();
  const now = at(0);

  const users: MockDb["users"] = {};
  for (const [i, [key, name, stage, flags, blurb, fields, matchingOnly]] of PEOPLE.entries()) {
    const visibility: MockUser["visibility"] = {};
    for (const field of Object.keys(fields) as S["ProfileField"][]) {
      const fallback = field === "faith_context" && key !== "grace" ? "matching_only" : "public";
      visibility[field] = matchingOnly.includes(field) ? "matching_only" : fallback;
    }
    users[U[key]] = {
      id: U[key],
      display_name: name,
      avatar: AVATARS[i],
      stage,
      is_admin: !!flags.admin,
      is_organiser: !!flags.organiser,
      blurb,
      listed: !!flags.listed,
      onboarding_completed: key !== "tom",
      faith_matching_opt_in: !!flags.faith,
      fields,
      visibility,
      contact: { email: `${key}@example.test`, other: `WhatsApp: ${key}-synthetic`, phone: null },
      updated_at: at(-20),
    };
  }

  const event = (
    eid: string, title: string, days: number, state: S["EventState"], extra: Partial<MockEvent>,
  ): MockEvent => ({
    id: eid, organiser: U.olivia, co_hosts: [], title, description: null,
    starts_at: at(days), ends_at: at(days, 2), timezone: "Asia/Hong_Kong", mode: "in_person", state,
    venue_id: null, venue_text: null, capacity: null, price_amount: "80.00", price_currency: "HKD",
    includes: "One drink", circle_id: null, added_after_event: false, approvals: [], registrations: [],
    attendance: {}, reconnect: [], code: null, attempts: {}, ...extra,
  });
  const approved = [{ admin: U.ada, decided_at: at(-10), decision: "approve" as const, reason: null }];
  const confirmed = (): MockAttendance => ({ status: "confirmed", source: "organiser", updated_at: at(-3, 3) });

  return {
    version: DB_VERSION,
    session: { demo_access: false, user_id: null },
    users,
    blocks: [{ blocker: U.mei, blocked: U.ken, created_at: at(-2) }],
    requests: [
      { id: id(5, 1), sender: U.sam, recipient: U.lily, status: "accepted", created_at: at(-6) },
      { id: id(5, 2), sender: U.ravi, recipient: U.mei, status: "pending", created_at: at(-1) },
      { id: id(5, 3), sender: U.dee, recipient: U.sam, status: "declined", created_at: at(-4) },
    ],
    connections: [
      {
        id: id(6, 1), a: U.sam, b: U.lily, connected_at: at(-5), ended_at: null, shares: [U.sam],
        catch_ups: [{ id: "seed-catch-up", author: U.sam, on_date: at(-2).slice(0, 10), rating: 4 }],
      },
      // Not in the backend seed: Grace ended it and Sam kept notes, so Past connections can be shown.
      { id: id(6, 2), a: U.sam, b: U.grace, connected_at: at(-60), ended_at: at(-20), shares: [], catch_ups: [] },
    ],
    journal: { deleted: [], done: {} },
    circles: [
      {
        id: C.table, name: "Founders' Table",
        purpose: "A monthly table for owners in their first three years to compare notes on customers, cash and hiring.",
        tags: ["finding_customers", "cash_flow", "hiring_team"], admission_policy: "approval",
        member_list_visibility: "members", meeting_mode: "in_person", area: "kowloon",
        faith_tagged: false, faith_context_label: null, community_tagged: false, community_label: null,
        facilitators: [U.felix], members: [U.sam, U.mei], applicants: [{ user_id: U.ravi, applied_at: at(-1) }],
      },
      {
        id: C.faith, name: "Faith & Work Circle",
        purpose: "Entrepreneurs who want to talk about work, purpose and community together.",
        tags: ["social_impact", "leadership"], admission_policy: "open", member_list_visibility: "everyone",
        meeting_mode: "in_person", area: "hong_kong_island",
        faith_tagged: true, faith_context_label: "Christian", community_tagged: false, community_label: null,
        facilitators: [U.grace], members: [U.lily], applicants: [],
      },
      {
        id: C.community, name: "Filipino Founders in Hong Kong",
        purpose: "A circle for founders with roots in the Philippines to share contacts, suppliers and encouragement. Anyone who feels at home here is welcome.",
        tags: ["finding_customers", "community_building"], admission_policy: "open",
        member_list_visibility: "members", meeting_mode: "either", area: null,
        faith_tagged: false, faith_context_label: null, community_tagged: true, community_label: "Filipino",
        facilitators: [U.chris], members: [], applicants: [],
      },
    ],
    venues: [
      { id: V.cafe, name: "Harbour Beans Cafe (synthetic)", area: "Sheung Wan",
        address_hint: "Ground floor, near the MTR", capacity: 30, notes: "Quiet before 10am", synthetic: true },
      { id: V.hall, name: "Kowloon Community Hall (synthetic)", area: "Mong Kok",
        address_hint: null, capacity: null, notes: null, synthetic: true },
    ],
    events: [
      event(E.coffee, "Founders' Coffee Morning", -3, "approved", {
        venue_id: V.cafe, description: "An informal morning for owners to meet.", capacity: 20,
        co_hosts: [U.chris], approvals: approved,
        registrations: [U.mei, U.nina, U.tom, U.ravi].map((user_id) => ({ user_id, at: at(-9) })),
        attendance: { [U.mei]: confirmed(), [U.nina]: confirmed(), [U.ravi]: confirmed() },
        reconnect: [U.mei, U.nina],
        code: { value: SEED_EVENT_CODE, active: true, valid_until: at(4) },
      }),
      event(E.pricing, "Pricing Workshop for New Owners", 14, "submitted", {
        venue_id: V.hall, description: "Hands-on session on setting prices.",
      }),
      event(E.evening, "Founders' Table Open Evening", 7, "approved", {
        venue_text: "Felix's office, Tsim Sha Tsui", circle_id: C.table,
        description: "Meet the Founders' Table circle.", approvals: approved,
      }),
      event(E.draft, "Export Basics (draft)", 30, "draft", {}),
    ],
    reports: [
      { id: id(7, 1), reporter: U.mei, subject: U.ken, created_at: at(-2),
        reason: "Kept messaging me elsewhere after I said no (synthetic example)." },
    ],
    accessLog: [],
    drafts: {},
    ai: { suggest: {}, assist: {}, calls: 0, fallbacks: 0, accepted: 0, discarded: 0 },
  };
  void now;
}

// --- vocabulary: values from backend/app/domain/vocab.py, labels by the same rule ---

const LABELS: Record<string, string> = {
  ai_tools: "AI tools", ecommerce: "E-commerce", new: "New entrepreneur", seasoned: "Seasoned entrepreneur",
  aspiring: "Thinking of starting", food_beverage: "Food & beverage", health_wellness: "Health & wellness",
  creative_media: "Creative & media", finance_fintech: "Finance & fintech", logistics_trade: "Logistics & trade",
  hospitality_tourism: "Hospitality & tourism", nonprofit_social: "Non-profit & social enterprise",
  hong_kong_island: "Hong Kong Island", cofounder: "Co-founder", finding_cofounder: "Finding a co-founder",
  licensing_regulation: "Licensing & regulation", in_person: "In person",
  property_construction: "Property & construction", beauty_fashion: "Beauty & fashion",
  burnout_wellbeing: "Burnout & wellbeing", family_business_balance: "Balancing family and business",
};
export const label = (value: string) =>
  LABELS[value] ?? (value.charAt(0).toUpperCase() + value.slice(1)).replaceAll("_", " ");
const labelled = (values: readonly string[]): S["LabelledValue"][] =>
  values.map((value) => ({ value, label: label(value) }));

export const INTERESTS: S["Interest"][] = ["marketing", "sales", "branding", "product", "operations", "finance",
  "fundraising", "hiring", "leadership", "ai_tools", "ecommerce", "exports", "sustainability", "social_impact",
  "community_building"];
export const CHALLENGES: S["Challenge"][] = ["validating_idea", "finding_customers", "pricing", "cash_flow",
  "raising_capital", "hiring_team", "finding_cofounder", "time_management", "scaling_operations", "going_digital",
  "licensing_regulation", "burnout_wellbeing", "family_business_balance"];
export const LOOKING_FOR: S["LookingFor"][] = ["peer_support", "accountability_partner", "mentor", "mentee",
  "cofounder", "collaborators", "customer_intros", "investor_intros", "learning_group", "fellowship"];
export const INDUSTRIES: S["Industry"][] = ["food_beverage", "retail", "technology", "professional_services",
  "education", "health_wellness", "creative_media", "finance_fintech", "logistics_trade", "manufacturing",
  "hospitality_tourism", "nonprofit_social", "property_construction", "beauty_fashion", "other"];
export const PROFILE_FIELDS: S["ProfileField"][] = ["looking_for", "interests", "challenges", "industry", "summary",
  "area", "meeting_mode", "time_windows", "faith_context"];

export const VOCABULARY: S["Vocabulary"] = {
  stages: labelled(["seasoned", "new", "aspiring"]),
  interests: labelled(INTERESTS),
  challenges: labelled(CHALLENGES),
  looking_for: labelled(LOOKING_FOR),
  industries: labelled(INDUSTRIES),
  areas: labelled(["hong_kong_island", "kowloon", "new_territories", "outlying_islands"]),
  meeting_modes: labelled(["in_person", "online", "either"]),
  time_windows: labelled(["weekday_daytime", "weekday_evening", "weekend"]),
  visibility_fields: labelled(PROFILE_FIELDS),
  limits: { summary_max: 200, free_text_max: 1500, faith_context_max: 80, tags_max: 8 },
};
