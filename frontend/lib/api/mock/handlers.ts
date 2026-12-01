import type { S } from "../types";
import {
  conflict, forbidden, invalid, MockError, notFound, sleep,
  type AiMode, type Handlers, type Scenario,
} from "./fetch";
import { deleteAllMine, journalCounts, journalHandlers, ownCatchUps, type MockCatchUp } from "./journal";
import {
  CHALLENGES, INDUSTRIES, INTERESTS, label, LOOKING_FOR, MOCK_ACCESS_CODE, PROFILE_FIELDS, VOCABULARY,
  type FieldValues, type MockCircle, type MockDb, type MockEvent, type MockUser,
} from "./seed";

/**
 * Mock handlers, one per backend operation. The rules mirror backend/app/services/policy.py
 * closely enough for the UI states to be real: nothing is listed without consent,
 * "Private: matching" fields never reach another person's card, unpublished events are
 * not-found, and the reconnection list needs confirmed attendance.
 */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const iso = (ms = Date.now()) => new Date(ms).toISOString();
const newId = () => crypto.randomUUID();

// --- people ---

const ref = (u: MockUser): S["PersonRef"] => ({ id: u.id, display_name: u.display_name });
const user = (db: MockDb, id: string) => {
  const u = db.users[id];
  if (!u) throw notFound("We couldn't find that person.");
  return u;
};
const facilitates = (db: MockDb, id: string) => db.circles.some((c) => c.facilitators.includes(id));

function roles(db: MockDb, u: MockUser): S["Role"][] {
  const out: S["Role"][] = ["participant"];
  if (u.is_organiser) out.push("organiser");
  if (facilitates(db, u.id)) out.push("facilitator");
  if (u.is_admin) out.push("admin");
  return out;
}

function sessionState(db: MockDb): S["SessionState"] {
  const u = db.session.user_id ? db.users[db.session.user_id] : null;
  return {
    demo_access: db.session.demo_access,
    user: u
      ? { id: u.id, display_name: u.display_name, stage: u.stage, roles: roles(db, u),
          onboarding_completed: u.onboarding_completed, synthetic: true }
      : null,
  };
}

const isBlocked = (db: MockDb, a: string, b: string) =>
  db.blocks.some((x) => (x.blocker === a && x.blocked === b) || (x.blocker === b && x.blocked === a));

const connectionOf = (db: MockDb, a: string, b: string) =>
  db.connections.find((c) => c.ended_at === null && ((c.a === a && c.b === b) || (c.a === b && c.b === a)));

function relationship(db: MockDb, me: string, other: string): S["Relationship"] {
  const connection = connectionOf(db, me, other);
  if (connection) return { status: "connected", connection_id: connection.id, request_id: null };
  // A declined request still reads as sent to its sender (backend.md Assumptions, OQ-06).
  const sent = db.requests.find(
    (r) => r.sender === me && r.recipient === other && (r.status === "pending" || r.status === "declined"),
  );
  if (sent) return { status: "request_sent", request_id: sent.id, connection_id: null };
  const received = db.requests.find((r) => r.sender === other && r.recipient === me && r.status === "pending");
  if (received) return { status: "request_received", request_id: received.id, connection_id: null };
  return { status: "none", request_id: null, connection_id: null };
}

const isPublic = (u: MockUser, field: S["ProfileField"]) =>
  (u.visibility[field] ?? (field === "faith_context" ? "matching_only" : "public")) === "public";

/** What another person sees: public fields only, never contact details (AC-019, MN-002). */
function personCard(db: MockDb, me: string, u: MockUser): S["PersonCard"] {
  const f = u.fields;
  const show = <T,>(field: S["ProfileField"], value: T | undefined, empty: T): T =>
    isPublic(u, field) && value !== undefined && value !== null ? value : empty;
  return {
    id: u.id,
    display_name: u.display_name,
    avatar: u.avatar,
    stage: u.stage,
    relationship: relationship(db, me, u.id),
    looking_for: show("looking_for", f.looking_for, []),
    interests: show("interests", f.interests, []),
    challenges: show("challenges", f.challenges, []),
    industry: show("industry", f.industry, null),
    summary: show("summary", f.summary, null),
    area: show("area", f.area, null),
    meeting_mode: show("meeting_mode", f.meeting_mode, null),
    time_windows: show("time_windows", f.time_windows, []),
    faith_context: show("faith_context", f.faith_context, null),
  };
}

function ownProfile(u: MockUser): S["OwnProfile"] {
  const visibility: Record<string, S["Visibility"]> = {};
  for (const field of PROFILE_FIELDS) {
    visibility[field] = u.visibility[field] ?? (field === "faith_context" ? "matching_only" : "public");
  }
  return {
    display_name: u.display_name,
    stage: u.stage,
    looking_for: u.fields.looking_for ?? [],
    interests: u.fields.interests ?? [],
    challenges: u.fields.challenges ?? [],
    industry: u.fields.industry ?? null,
    summary: u.fields.summary ?? null,
    area: u.fields.area ?? null,
    meeting_mode: u.fields.meeting_mode ?? null,
    time_windows: u.fields.time_windows ?? [],
    faith_context: u.fields.faith_context ?? null,
    faith_matching_opt_in: u.faith_matching_opt_in,
    contact: u.contact,
    directory_listed: u.listed,
    onboarding_completed: u.onboarding_completed,
    visibility,
    updated_at: u.updated_at,
  };
}

const discoverable = (db: MockDb, me: string) =>
  Object.values(db.users).filter((u) => u.listed && u.id !== me && !isBlocked(db, me, u.id));

// --- circles ---

/** The person's own membership row, for staff scope (MD-022). Mirrors backend
 * `policy.membership_status`: facilitation is not counted, and a facilitator's legacy
 * applicant row is not an application. */
const ownMembership = (c: MockCircle, id: string): S["MembershipStatus"] =>
  c.members.includes(id) ? "member"
    : c.applicants.some((a) => a.user_id === id) && !c.facilitators.includes(id) ? "applicant" : "none";
/** What the API reports. A facilitator is a member of every circle they facilitate
 * (operator decision 2026-11-21); mirrors backend `policy.viewer_membership`. */
const membership = (c: MockCircle, id: string): S["MembershipStatus"] =>
  c.facilitators.includes(id) ? "member" : ownMembership(c, id);
/** Member rows plus facilitators, each counted once (backend `policy.member_ids`). */
const memberIds = (c: MockCircle) => [...new Set([...c.members, ...c.facilitators])];
/** Applicants, never the circle's own facilitators. */
const applicantsOf = (c: MockCircle) => c.applicants.filter((a) => !c.facilitators.includes(a.user_id));
const canManageCircle = (c: MockCircle, me: MockUser) => me.is_admin || c.facilitators.includes(me.id);

function circleCard(c: MockCircle, me: MockUser): S["CircleCard"] {
  return {
    id: c.id, name: c.name, purpose: c.purpose, tags: c.tags, admission_policy: c.admission_policy,
    area: c.area, meeting_mode: c.meeting_mode, member_count: memberIds(c).length,
    my_membership: membership(c, me.id), i_am_facilitator: c.facilitators.includes(me.id),
    faith_tagged: c.faith_tagged, faith_context_label: c.faith_context_label,
    community_tagged: c.community_tagged, community_label: c.community_label,
  };
}

function circleDetail(db: MockDb, c: MockCircle, me: MockUser): S["CircleDetail"] {
  const manage = canManageCircle(c, me);
  const seesMembers =
    manage || c.member_list_visibility === "everyone" ||
    (c.member_list_visibility === "members" && membership(c, me.id) === "member");
  return {
    ...circleCard(c, me),
    member_list_visibility: c.member_list_visibility,
    facilitators: c.facilitators.map((id) => ref(db.users[id])),
    members: seesMembers
      ? memberIds(c)
        .filter((id) => manage || !isBlocked(db, me.id, id))
        .map((id) => ({ ...ref(db.users[id]), is_facilitator: c.facilitators.includes(id) }))
        .sort((a, b) => a.display_name.toLowerCase().localeCompare(b.display_name.toLowerCase()))
      : null,
    pending_applications: manage ? applicantsOf(c).length : null,
    linked_events: db.events
      .filter((e) => e.circle_id === c.id && e.state === "approved")
      .map((e) => ({ id: e.id, title: e.title, starts_at: e.starts_at })),
  };
}

const circle = (db: MockDb, id: string) => {
  const c = db.circles.find((x) => x.id === id);
  if (!c) throw notFound("We couldn't find that circle.");
  return c;
};
const managedCircle = (db: MockDb, id: string, me: MockUser) => {
  const c = circle(db, id);
  if (!canManageCircle(c, me)) throw forbidden("Only this circle's facilitator or the admin can do that.");
  return c;
};

// --- events ---

const ended = (e: MockEvent) => Date.parse(e.ends_at) <= Date.now();
const started = (e: MockEvent) => Date.parse(e.starts_at) <= Date.now();
const canManageEvent = (e: MockEvent, me: MockUser) => e.organiser === me.id || e.co_hosts.includes(me.id);
const venueOf = (db: MockDb, e: MockEvent) => db.venues.find((v) => v.id === e.venue_id) ?? null;

function myStatus(e: MockEvent, me: MockUser): S["MyEventStatus"] {
  const a = e.attendance[me.id];
  return {
    registered: e.registrations.some((r) => r.user_id === me.id),
    attendance: a?.status ?? "none",
    attendance_source: a?.status === "confirmed" ? a.source : null,
    reconnect_opted_in: e.reconnect.includes(me.id),
    is_organiser: e.organiser === me.id,
    can_manage: canManageEvent(e, me),
  };
}

function eventCard(db: MockDb, e: MockEvent, me: MockUser): S["EventCard"] {
  return {
    id: e.id, title: e.title, starts_at: e.starts_at, ends_at: e.ends_at, timezone: e.timezone,
    mode: e.mode, state: e.state, has_ended: ended(e), added_after_event: e.added_after_event,
    venue_name: venueOf(db, e)?.name ?? e.venue_text, price_amount: e.price_amount,
    price_currency: e.price_currency, my: myStatus(e, me),
  };
}

function eventDetail(db: MockDb, e: MockEvent, me: MockUser): S["EventDetail"] {
  const linked = db.circles.find((c) => c.id === e.circle_id);
  const staff = canManageEvent(e, me) || me.is_admin;
  return {
    ...eventCard(db, e, me),
    description: e.description, includes: e.includes, capacity: e.capacity,
    venue: venueOf(db, e), venue_text: e.venue_text,
    organiser: ref(db.users[e.organiser]),
    co_hosts: e.co_hosts.map((id) => ref(db.users[id])),
    circle: linked ? { id: linked.id, display_name: linked.name } : null,
    registered_count: e.registrations.length,
    approvals: staff
      ? e.approvals.map((a) => ({ admin: ref(db.users[a.admin]), decided_at: a.decided_at, decision: a.decision, reason: a.reason }))
      : null,
  };
}

/** Publication gate (AC-006): an unpublished event is not-found to everyone but its hosts and the admin. */
function visibleEvent(db: MockDb, id: string, me: MockUser) {
  const e = db.events.find((x) => x.id === id);
  const published = e && (e.state === "approved" || e.state === "cancelled");
  if (!e || !(published || canManageEvent(e, me) || me.is_admin)) throw notFound("We couldn't find that event.");
  return e;
}
function publishedEvent(db: MockDb, id: string, me: MockUser) {
  const e = visibleEvent(db, id, me);
  if (e.state === "cancelled") throw new MockError(409, "event_cancelled", "This event was cancelled.");
  if (e.state !== "approved") throw notFound("We couldn't find that event.");
  return e;
}
function managedEvent(db: MockDb, id: string, me: MockUser) {
  const e = visibleEvent(db, id, me);
  if (!canManageEvent(e, me)) throw forbidden("Only the event's hosts can do that.");
  return e;
}
function organisedEvent(db: MockDb, id: string, me: MockUser) {
  const e = visibleEvent(db, id, me);
  if (e.organiser !== me.id) throw forbidden("Only the event's organiser can do that.");
  return e;
}

function setAttendance(e: MockEvent, userId: string, status: S["AttendanceStatus"], source: S["AttendanceSource"] | null) {
  const previous = e.attendance[userId];
  e.attendance[userId] = { ...previous, status, source, updated_at: iso() };
  // Leaving `confirmed` removes that person's reconnection consent for this event.
  if (status !== "confirmed") e.reconnect = e.reconnect.filter((id) => id !== userId);
}

function hostAttendance(db: MockDb, e: MockEvent): S["HostAttendance"] {
  const row = (userId: string): S["AttendanceRow"] => {
    const a = e.attendance[userId];
    const registration = e.registrations.find((r) => r.user_id === userId);
    return {
      user_id: userId, display_name: db.users[userId].display_name,
      registered: !!registration, registered_at: registration?.at ?? null,
      attendance: a?.status ?? "none", source: a?.status === "confirmed" ? a.source : null,
      updated_at: a?.updated_at ?? null,
    };
  };
  const entries = Object.entries(e.attendance);
  const confirmed = entries.filter(([, a]) => a.status === "confirmed");
  const byCode = confirmed.filter(([, a]) => a.source === "code").map(([id]) => id);
  const listed = new Set([
    ...e.registrations.map((r) => r.user_id),
    ...confirmed.filter(([, a]) => a.source !== "code").map(([id]) => id),
  ]);
  const claims = entries.filter(([, a]) => a.status === "claimed");
  return {
    people: [...listed].map(row),
    joined_by_code: byCode.map(row),
    claims: claims.map(([id, a]) => ({
      claim_id: a.claim_id ?? id, user_id: id, display_name: db.users[id].display_name,
      claimed_at: a.claimed_at ?? a.updated_at,
    })),
    checkin_code: { active: !!e.code?.active, valid_until: e.code?.active ? e.code.valid_until : null },
    counts: {
      registered: e.registrations.length,
      confirmed: confirmed.length,
      confirmed_by_organiser: confirmed.filter(([, a]) => a.source === "organiser").length,
      confirmed_by_claim: confirmed.filter(([, a]) => a.source === "claim").length,
      confirmed_by_code: byCode.length,
      claims_pending: claims.length,
    },
  };
}

function applyEvent(db: MockDb, e: MockEvent, body: S["EventWrite"]) {
  const errors: S["FieldError"][] = [];
  if (!body.title?.trim()) errors.push({ field: "title", message: "Give the event a title." });
  if (body.title && body.title.length > 120) errors.push({ field: "title", message: "Keep the title under 120 characters." });
  if (!(Date.parse(body.ends_at) > Date.parse(body.starts_at))) {
    errors.push({ field: "ends_at", message: "The end must be after the start." });
  }
  const hasPrice = body.price_amount !== null && body.price_amount !== undefined && body.price_amount !== "";
  if (hasPrice !== !!body.price_currency) {
    errors.push({ field: "price_amount", message: "Give a price and its currency together." });
  }
  if (errors.length) throw invalid(errors);
  if (body.venue_id && !db.venues.some((v) => v.id === body.venue_id)) throw notFound("We couldn't find that venue.");
  if (body.circle_id && !db.circles.some((c) => c.id === body.circle_id)) throw notFound("We couldn't find that circle.");
  Object.assign(e, {
    title: body.title.trim(), description: body.description ?? null, starts_at: body.starts_at,
    ends_at: body.ends_at, timezone: body.timezone ?? "Asia/Hong_Kong", mode: body.mode,
    venue_id: body.venue_id ?? null, venue_text: body.venue_text ?? null, capacity: body.capacity ?? null,
    price_amount: hasPrice ? Number(body.price_amount).toFixed(2) : null,
    price_currency: hasPrice ? body.price_currency ?? null : null,
    includes: body.includes ?? null, circle_id: body.circle_id ?? null,
    added_after_event: Date.parse(body.starts_at) < Date.now(),
  } satisfies Partial<MockEvent>);
}

// --- connections ---

function connectionOut(db: MockDb, c: MockDb["connections"][number], me: MockUser, scenario: Scenario): S["Connection"] {
  const otherId = c.a === me.id ? c.b : c.a;
  const other = db.users[otherId];
  const mine = c.shares.includes(me.id);
  const theirs = c.shares.includes(otherId);
  const blocked = isBlocked(db, me.id, otherId);
  return {
    id: c.id, connected_at: c.connected_at, person: personCard(db, me.id, other),
    contact_sharing: { mine, theirs },
    // Contact details exist in the response only when both sides share (AC-004).
    their_contact: mine && theirs && !blocked ? other.contact : null,
    catch_ups: ownCatchUps(c, me).map(catchUpOut),
    journal: journalCounts(db, me, c, scenario),
  };
}
const catchUpOut = (x: MockCatchUp): S["CatchUp"] => ({ id: x.id, on_date: x.on_date, rating: x.rating });
function checkCatchUpDate(c: MockDb["connections"][number], me: MockUser, day: string, skip?: string) {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  if (day > today) throw new MockError(422, "date_in_future", "Choose today or an earlier date.");
  if (c.catch_ups.some((x) => x.author === me.id && x.on_date === day && x.id !== skip)) {
    const when = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" }).format(new Date(`${day}T00:00:00`));
    throw conflict("catch_up_same_day", `You've already logged a catch-up on ${when}. Edit that one instead.`);
  }
}
function myConnection(db: MockDb, id: string, me: MockUser) {
  const c = db.connections.find((x) => x.id === id && x.ended_at === null && (x.a === me.id || x.b === me.id));
  if (!c) throw notFound();
  return c;
}
const requestOut = (db: MockDb, r: MockDb["requests"][number], me: MockUser): S["ConnectionRequest"] => {
  const incoming = r.recipient === me.id;
  return {
    id: r.id, created_at: r.created_at, direction: incoming ? "incoming" : "outgoing",
    person: personCard(db, me.id, db.users[incoming ? r.sender : r.recipient]),
  };
};

/** People I may send a request to: seen in the directory, an event list, or already linked. */
function visiblePeople(db: MockDb, me: MockUser) {
  const ids = new Set(discoverable(db, me.id).map((u) => u.id));
  for (const e of db.events) {
    if (e.reconnect.includes(me.id)) e.reconnect.forEach((id) => ids.add(id));
  }
  ids.delete(me.id);
  return ids;
}

// --- discovery ---

type DiscoverFilters = {
  stage?: S["Stage"][] | null; interests?: S["Interest"][] | null; challenges?: S["Challenge"][] | null;
  area?: S["Area"] | null; meeting_mode?: S["MeetingMode"] | null; circle_faith_tagged?: boolean | null;
};

function discoverResults(db: MockDb, me: MockUser, q: DiscoverFilters): S["DiscoverResults"] {
  // Same rules as backend/app/services/discovery.py. Filters match public fields only,
  // so a filter can never reveal a Private: matching value.
  const all = <T,>(wanted: T[] | null | undefined, has: T[] | undefined) =>
    !wanted?.length || wanted.every((w) => (has ?? []).includes(w));
  const modeOk = (mode: S["MeetingMode"] | null | undefined, allowNull: boolean) =>
    !q.meeting_mode || q.meeting_mode === "either" || mode === q.meeting_mode || mode === "either" || (allowNull && mode == null);
  const people = discoverable(db, me.id)
    .map((u) => personCard(db, me.id, u))
    .filter(
      (p) =>
        (!q.stage?.length || q.stage.includes(p.stage)) &&
        all(q.interests, p.interests) && all(q.challenges, p.challenges) &&
        (!q.area || p.area === q.area) && modeOk(p.meeting_mode, false),
    );
  // Circles ignore the stage filter; a circle with no area or meeting mode still matches.
  const topics = [...(q.interests ?? []), ...(q.challenges ?? [])] as string[];
  const circles = db.circles
    .filter(
      (c) =>
        (q.circle_faith_tagged == null || c.faith_tagged === q.circle_faith_tagged) &&
        all(topics, c.tags) && (!q.area || c.area === q.area || c.area == null) && modeOk(c.meeting_mode, true),
    )
    .map((c) => circleCard(c, me));
  return { people, circles };
}

const RATE_LIMIT = 10;
function rateLimited(log: Record<string, string[]>, me: string): string | null {
  const recent = (log[me] ?? []).filter((t) => Date.parse(t) > Date.now() - HOUR);
  log[me] = recent;
  return recent.length >= RATE_LIMIT ? iso(Date.parse(recent[0]) + HOUR) : null;
}

const AI_MESSAGES: Record<S["AiFallback"]["code"], string> = {
  ai_unavailable: "This didn't work just now. Nothing was lost.",
  ai_timeout: "This took too long, so we stopped. Nothing was lost.",
  ai_budget_exhausted: "AI help is switched off for this demo because its budget is used up.",
  rate_limited: `You've used ${RATE_LIMIT} of these this hour.`,
  no_candidates: "There is nobody to suggest yet. Try the filters, or check back later.",
};
const aiFallback = (code: S["AiFallback"]["code"], retry_at: string | null = null): S["AiFallback"] => ({
  code, message: AI_MESSAGES[code], retry_at,
});
const isFallbackMode = (mode: AiMode): mode is S["AiFallback"]["code"] => mode in AI_MESSAGES;

const list = (values: string[]) => {
  const labels = values.map((v) => label(v).toLowerCase());
  return labels.length > 1 ? `${labels.slice(0, -1).join(", ")} and ${labels.at(-1)}` : labels[0];
};

/** Stand-in for the suggestion crew: reasons cite only fields shown on the card (CR-006, CR-015). */
function suggestionItems(db: MockDb, me: MockUser): S["SuggestionItem"][] {
  const mine = me.fields;
  const scored: { score: number; item: S["SuggestionItem"] }[] = [];

  for (const u of discoverable(db, me.id)) {
    if (connectionOf(db, me.id, u.id)) continue;
    const card = personCard(db, me.id, u);
    const cited: string[] = [];
    const parts: string[] = [];
    const interests = (card.interests ?? []).filter((t) => mine.interests?.includes(t));
    const challenges = (card.challenges ?? []).filter((t) => mine.challenges?.includes(t));
    if (interests.length) {
      cited.push("interests");
      parts.push(`You both list ${list(interests)} as an interest.`);
    }
    if (challenges.length) {
      cited.push("challenges");
      parts.push(`You are both working on ${list(challenges)}.`);
    }
    if (mine.looking_for?.includes("mentor") && card.looking_for?.includes("mentee")) {
      cited.push("looking_for");
      parts.push("You are looking for a mentor, and they would like to mentor someone.");
    } else if (mine.looking_for?.includes("mentee") && card.looking_for?.includes("mentor")) {
      cited.push("looking_for");
      parts.push("They are looking for a mentor, which you offer.");
    }
    if (card.industry && card.industry === mine.industry) {
      cited.push("industry");
      parts.push(`You both work in ${label(card.industry).toLowerCase()}.`);
    }
    if (!parts.length) continue;
    if (card.area && card.area === mine.area) {
      cited.push("area");
      parts.push(`You are both around ${label(card.area)}.`);
    }
    const reason = parts.slice(0, 2).join(" ");
    scored.push({ score: cited.length, item: { kind: "person", person: card, circle: null, reason, cited_fields: cited } });
  }

  for (const c of db.circles) {
    // Community circles are browse-only and never suggested; faith-tagged ones need the opt-in.
    if (c.community_tagged || membership(c, me.id) !== "none") continue;
    if (c.faith_tagged && !me.faith_matching_opt_in) continue;
    const interests = c.tags.filter((t) => (mine.interests as string[] | undefined)?.includes(t));
    const challenges = c.tags.filter((t) => (mine.challenges as string[] | undefined)?.includes(t));
    if (!interests.length && !challenges.length) continue;
    const cited = [...(interests.length ? ["interests"] : []), ...(challenges.length ? ["challenges"] : [])];
    const reason = challenges.length
      ? `This circle talks about ${list(challenges)}, which you listed as a challenge.`
      : `This circle is about ${list(interests)}, one of your interests.`;
    scored.push({ score: cited.length, item: { kind: "circle", circle: circleCard(c, me), person: null, reason, cited_fields: cited } });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, 10).map((s) => s.item);
}

// --- profile assistant ---

const SENSITIVE = /\b(church|faith|christian|god|pray\w*|muslim|buddhis\w*|religio\w*|sick|illness|cancer|depress\w*|anxiety|health|wife|husband|divorce\w*|pregnan\w*|kids?|children|family)\b/i;
const SYNONYMS: [RegExp, { interests?: S["Interest"]; challenges?: S["Challenge"]; looking_for?: S["LookingFor"]; industry?: S["Industry"] }][] = [
  [/\bcustomers?\b/i, { challenges: "finding_customers" }],
  [/\bcash ?flow\b/i, { challenges: "cash_flow" }],
  [/\b(price|pricing)\b/i, { challenges: "pricing" }],
  [/\b(hire|hiring|staff)\b/i, { interests: "hiring", challenges: "hiring_team" }],
  [/\b(investors?|funding|raise)\b/i, { interests: "fundraising", challenges: "raising_capital" }],
  [/\bco-?founder\b/i, { looking_for: "cofounder", challenges: "finding_cofounder" }],
  [/\bmentor\b/i, { looking_for: "mentor" }],
  [/\b(peers?|others like me|support)\b/i, { looking_for: "peer_support" }],
  [/\baccountab\w+\b/i, { looking_for: "accountability_partner" }],
  [/\b(online shop|online store|e-?commerce|shopify)\b/i, { interests: "ecommerce" }],
  [/\b(ai|chatgpt|automation)\b/i, { interests: "ai_tools" }],
  [/\b(brand|branding)\b/i, { interests: "branding" }],
  [/\b(instagram|social media|marketing|market it)\b/i, { interests: "marketing" }],
  [/\b(bakery|cafe|café|restaurant|food|catering)\b/i, { industry: "food_beverage" }],
  [/\b(shop|stall|retail|store)\b/i, { industry: "retail" }],
  [/\b(app|software|saas|tech)\b/i, { industry: "technology" }],
  [/\b(tutor\w*|school|teach\w*|course)\b/i, { industry: "education" }],
  [/\b(consult\w*|accounting|agency)\b/i, { industry: "professional_services" }],
];

/** Stand-in for the profile assistant: every tag traces to words in the author's text (MN-014). */
function draftFrom(text: string): S["ProfileDraft"] {
  const sentences = text.split(/(?<=[.!?])\s+/).filter((s) => !SENSITIVE.test(s));
  const safe = sentences.join(" ");
  const draft: Required<Pick<S["ProfileDraft"], "interests" | "challenges" | "looking_for">> & S["ProfileDraft"] = {
    interests: [], challenges: [], looking_for: [], industry: null, summary: null,
  };
  const lower = safe.toLowerCase();
  const byLabel = <T extends string>(values: T[], into: T[]) =>
    values.forEach((v) => lower.includes(label(v).toLowerCase()) && !into.includes(v) && into.push(v));
  byLabel(INTERESTS, draft.interests);
  byLabel(CHALLENGES, draft.challenges);
  byLabel(LOOKING_FOR, draft.looking_for);
  draft.industry = INDUSTRIES.find((v) => v !== "other" && lower.includes(label(v).toLowerCase())) ?? null;
  for (const [pattern, tags] of SYNONYMS) {
    if (!pattern.test(safe)) continue;
    if (tags.interests && !draft.interests.includes(tags.interests)) draft.interests.push(tags.interests);
    if (tags.challenges && !draft.challenges.includes(tags.challenges)) draft.challenges.push(tags.challenges);
    if (tags.looking_for && !draft.looking_for.includes(tags.looking_for)) draft.looking_for.push(tags.looking_for);
    if (tags.industry && !draft.industry) draft.industry = tags.industry;
  }
  const first = sentences[0]?.trim() ?? "";
  draft.summary = first && first.length <= 200 ? first : null;
  return draft;
}

function validateProfile(body: S["ProfileUpdate"]) {
  const errors: S["FieldError"][] = [];
  const name = body.display_name?.trim() ?? "";
  if (!name) errors.push({ field: "display_name", message: "Add the name you'd like people to see." });
  if (name.length > 60) errors.push({ field: "display_name", message: `Keep your name under 60 characters: ${name.length} now.` });
  if (!["seasoned", "new", "aspiring"].includes(body.stage)) errors.push({ field: "stage", message: "Choose the stage that fits you best." });
  if ((body.summary?.length ?? 0) > 200) errors.push({ field: "summary", message: `Keep it under 200 characters: ${body.summary?.length} now.` });
  if ((body.faith_context?.length ?? 0) > 80) errors.push({ field: "faith_context", message: `Keep it under 80 characters: ${body.faith_context?.length} now.` });
  for (const field of ["interests", "challenges", "looking_for"] as const) {
    if ((body[field]?.length ?? 0) > 8) errors.push({ field, message: "Choose up to 8." });
  }
  if (errors.length) throw invalid(errors);
}

const adminOnly = (me: MockUser) => {
  if (!me.is_admin) throw forbidden("Only the admin can do that.");
};

function matchingFields(db: MockDb, viewer: MockUser, subject: MockUser, role: S["Role"], circleId: string | null): S["MatchingFieldsView"] {
  const names = PROFILE_FIELDS.filter((f) => !isPublic(subject, f) && subject.fields[f] != null);
  const fields: S["MatchingFieldsView"]["fields"] = {};
  for (const name of names) fields[name] = subject.fields[name as keyof FieldValues] as string | string[];
  // The access-log row is written before the fields are returned (CR-016).
  const entry: S["AccessLogEntry"] = {
    id: newId(), viewer: ref(viewer), viewer_role: role, subject: ref(subject), fields: names,
    viewed_at: iso(), circle_id: circleId,
  };
  db.accessLog.unshift(entry);
  return { access_log_id: entry.id, subject_id: subject.id, display_name: subject.display_name, fields };
}

function metrics(db: MockDb): S["Metrics"] {
  const endedEvents = db.events.filter((e) => e.state === "approved" && ended(e));
  const confirmedCount = (e: MockEvent) => Object.values(e.attendance).filter((a) => a.status === "confirmed").length;
  const opportunities = endedEvents.reduce((n, e) => n + confirmedCount(e), 0);
  const people = Object.keys(db.users).length;
  const pairsWith = (number: 1 | 2) =>
    db.connections.filter((c) => [c.a, c.b].some((p) => c.catch_ups.filter((x) => x.author === p).length >= number)).length;
  const requests = db.requests.length;
  return {
    synthetic: true,
    generated_at: iso(),
    funnel: [
      { key: "opportunities", label: "Reconnection opportunities (confirmed attendances at ended events)", count: opportunities,
        denominator: endedEvents.reduce((n, e) => n + e.registrations.length, 0), denominator_label: "registrations for those events", self_reported: false },
      { key: "event_opt_ins", label: "Event reconnection opt-ins", count: endedEvents.reduce((n, e) => n + e.reconnect.length, 0),
        denominator: opportunities, denominator_label: "opportunities", self_reported: false },
      { key: "directory_opt_ins", label: "Directory opt-ins", count: Object.values(db.users).filter((u) => u.listed).length,
        denominator: people, denominator_label: "people", self_reported: false },
      { key: "requests", label: "Connection requests sent", count: requests, denominator: people, denominator_label: "people", self_reported: false },
      { key: "acceptances", label: "Requests accepted", count: db.requests.filter((r) => r.status === "accepted").length,
        denominator: requests, denominator_label: "requests", self_reported: false },
      { key: "first_catch_up", label: "Pairs with a first catch-up", count: pairsWith(1),
        denominator: db.connections.length, denominator_label: "connected pairs", self_reported: true },
      { key: "second_catch_up", label: "Pairs with a second catch-up", count: pairsWith(2),
        denominator: pairsWith(1), denominator_label: "pairs with a first catch-up", self_reported: true },
    ],
    ai: {
      ai_enabled: true, calls: db.ai.calls, spend_usd: Number((db.ai.calls * 0.006).toFixed(3)), spend_cap_usd: 20,
      fallback_rate: db.ai.calls ? db.ai.fallbacks / db.ai.calls : null,
      schema_failure_rate: db.ai.calls ? 0 : null, dropped_item_rate: db.ai.calls ? 0 : null,
      p95_latency_ms: db.ai.calls ? 5200 : null,
      assistant_accepted: db.ai.accepted, assistant_discarded: db.ai.discarded,
    },
  };
}

export const handlers: Handlers = {
  "GET /healthz": () => ({ status: "ok" }),

  // --- session ---
  "GET /session": ({ db }) => sessionState(db),
  "POST /session/demo-access": ({ db, body }) => {
    if (body.access_code.trim().toLowerCase() !== MOCK_ACCESS_CODE) {
      throw forbidden("That access code didn't work.", "access_code_invalid");
    }
    db.session.demo_access = true;
    return sessionState(db);
  },
  "GET /session/personas": ({ db }) =>
    Object.values(db.users).map((u) => ({
      id: u.id, display_name: u.display_name, stage: u.stage, roles: roles(db, u), blurb: u.blurb,
    })),
  "POST /session/persona": ({ db, body }) => {
    if (!db.users[body.persona_id]) throw notFound("We couldn't find that persona.");
    db.session.user_id = body.persona_id;
    return sessionState(db);
  },
  "DELETE /session": ({ db }) => {
    db.session.user_id = null;
  },

  // --- vocabulary, profile ---
  "GET /vocabulary": () => VOCABULARY,
  "GET /me/profile": ({ me }) => ownProfile(me),
  "PUT /me/profile": ({ me, body }) => {
    validateProfile(body);
    me.display_name = body.display_name.trim();
    me.stage = body.stage;
    me.fields = {
      looking_for: body.looking_for ?? [], interests: body.interests ?? [], challenges: body.challenges ?? [],
      industry: body.industry ?? null, summary: body.summary?.trim() || null, area: body.area ?? null,
      meeting_mode: body.meeting_mode ?? null, time_windows: body.time_windows ?? [],
      faith_context: body.faith_context?.trim() || null,
    };
    me.faith_matching_opt_in = body.faith_matching_opt_in ?? false;
    if (body.contact) me.contact = body.contact;
    if (body.visibility) Object.assign(me.visibility, body.visibility);
    if (body.onboarding_completed != null) me.onboarding_completed = body.onboarding_completed;
    me.updated_at = iso();
    // Saving a profile never changes directory consent (MN-001).
    return ownProfile(me);
  },
  "PUT /me/directory-consent": ({ me, body }) => {
    me.listed = body.listed;
    return ownProfile(me);
  },
  "GET /me/profile/draft": ({ db, me }) => {
    const held = db.drafts[me.id];
    if (!held) throw notFound("There is no draft to show.");
    return { status: "draft", draft: held.draft, source_text: held.source_text, fallback: null, trace_id: null };
  },
  "POST /me/profile/draft": async ({ db, me, body, scenario, signal }) => {
    if (body.text.length > 1500) {
      throw invalid([{ field: "text", message: `Keep it under 1,500 characters: ${body.text.length.toLocaleString("en")} now.` }]);
    }
    if (!body.text.trim()) throw invalid([{ field: "text", message: "Write a sentence or two first." }]);
    const trace_id = newId().replaceAll("-", "");
    const fall = (code: S["AiFallback"]["code"], retry: string | null = null): S["DraftResponse"] => {
      db.ai.fallbacks += 1;
      return { status: "fallback", fallback: aiFallback(code, retry), draft: null, source_text: body.text, trace_id };
    };
    const retryAt = scenario.ai === "rate_limited" ? iso(Date.now() + 40 * 60_000) : rateLimited(db.ai.assist, me.id);
    if (retryAt) return fall("rate_limited", retryAt);
    db.ai.calls += 1;
    await sleep(scenario.ai === "slow" ? 8000 : 1600, signal);
    if (isFallbackMode(scenario.ai) && scenario.ai !== "no_candidates") return fall(scenario.ai);
    (db.ai.assist[me.id] ??= []).push(iso());
    const draft = draftFrom(body.text);
    // The draft is held with the session only; nothing is written to the profile (MN-013).
    db.drafts[me.id] = { draft, source_text: body.text };
    return { status: "draft", draft, source_text: body.text, fallback: null, trace_id };
  },
  "POST /me/profile/draft/accept": ({ db, me, body }) => {
    if (!db.drafts[me.id]) throw notFound("There is no draft to save. Your profile was not changed.");
    if ((body.summary?.length ?? 0) > 200) {
      throw invalid([{ field: "summary", message: `Keep it under 200 characters: ${body.summary?.length} now.` }]);
    }
    const f = me.fields;
    if (body.interests) f.interests = body.interests;
    if (body.challenges) f.challenges = body.challenges;
    if (body.looking_for) f.looking_for = body.looking_for;
    if (body.industry !== undefined) f.industry = body.industry;
    if (body.summary !== undefined) f.summary = body.summary?.trim() || null;
    if (body.visibility) Object.assign(me.visibility, body.visibility);
    delete db.drafts[me.id]; // the raw text goes with it (MN-015)
    db.ai.accepted += 1;
    me.updated_at = iso();
    return ownProfile(me);
  },
  "DELETE /me/profile/draft": ({ db, me }) => {
    if (db.drafts[me.id]) db.ai.discarded += 1;
    delete db.drafts[me.id];
  },

  // --- discovery ---
  "GET /directory": ({ db, me }) => ({ people: discoverable(db, me.id).map((u) => personCard(db, me.id, u)) }),
  "GET /discover": ({ db, me, query }) => discoverResults(db, me, query),
  "POST /suggestions": async ({ db, me, scenario, signal }) => {
    const trace_id = newId().replaceAll("-", "");
    const fall = (code: S["AiFallback"]["code"], retry: string | null = null): S["SuggestionsResponse"] => {
      db.ai.fallbacks += 1;
      return { status: "fallback", fallback: aiFallback(code, retry), filter_results: discoverResults(db, me, {}), items: [], trace_id };
    };
    const retryAt = scenario.ai === "rate_limited" ? iso(Date.now() + 40 * 60_000) : rateLimited(db.ai.suggest, me.id);
    if (retryAt) return fall("rate_limited", retryAt);
    if (scenario.ai === "ai_unavailable" || scenario.ai === "ai_budget_exhausted") return fall(scenario.ai);
    db.ai.calls += 1;
    await sleep(scenario.ai === "slow" ? 9000 : scenario.ai === "ai_timeout" ? 4000 : 2400, signal);
    if (scenario.ai === "ai_timeout" || scenario.ai === "no_candidates") return fall(scenario.ai);
    (db.ai.suggest[me.id] ??= []).push(iso());
    let items = suggestionItems(db, me);
    // "partial": the guardrail dropped items; the response never says how many.
    if (scenario.ai === "partial") items = items.slice(0, Math.max(1, Math.ceil(items.length / 2)));
    if (!items.length) return fall("no_candidates");
    return { status: "ok", items, fallback: null, filter_results: null, trace_id };
  },

  // --- requests and connections ---
  "GET /requests": ({ db, me }) => ({
    incoming: db.requests
      .filter((r) => r.recipient === me.id && r.status === "pending" && !isBlocked(db, me.id, r.sender))
      .map((r) => requestOut(db, r, me)),
    outgoing: db.requests
      .filter((r) => r.sender === me.id && (r.status === "pending" || r.status === "declined"))
      .map((r) => requestOut(db, r, me)),
  }),
  "POST /requests": ({ db, me, body }) => {
    if (body.recipient_id === me.id) throw new MockError(422, "cannot_request_self", "You can't send a request to yourself.");
    // Blocked, unlisted and unknown people all look the same: not found.
    if (!db.users[body.recipient_id] || isBlocked(db, me.id, body.recipient_id) || !visiblePeople(db, me).has(body.recipient_id)) {
      throw notFound("We couldn't find that person.");
    }
    if (connectionOf(db, me.id, body.recipient_id)) throw conflict("already_connected", "You're already connected.");
    const existing = db.requests.find(
      (r) => r.sender === me.id && r.recipient === body.recipient_id && (r.status === "pending" || r.status === "declined"),
    );
    if (existing) return requestOut(db, existing, me);
    const request = { id: newId(), sender: me.id, recipient: body.recipient_id, status: "pending" as const, created_at: iso() };
    db.requests.push(request);
    return requestOut(db, request, me);
  },
  "DELETE /requests/{request_id}": ({ db, me, path }) => {
    const r = db.requests.find((x) => x.id === path.request_id && (x.sender === me.id || x.recipient === me.id));
    if (!r) throw notFound();
    if (r.sender !== me.id) throw forbidden("Only the sender can withdraw a request.");
    r.status = "withdrawn";
  },
  "POST /requests/{request_id}/accept": ({ db, me, path, scenario }) => {
    const r = db.requests.find((x) => x.id === path.request_id && (x.sender === me.id || x.recipient === me.id));
    if (!r || r.status !== "pending") throw notFound();
    if (r.recipient !== me.id) throw forbidden("Only the person who received a request can answer it.");
    r.status = "accepted";
    const [a, b] = [r.sender, r.recipient].sort();
    const connection = { id: newId(), a, b, connected_at: iso(), ended_at: null, shares: [], catch_ups: [] };
    db.connections.push(connection);
    return connectionOut(db, connection, me, scenario);
  },
  "POST /requests/{request_id}/decline": ({ db, me, path }) => {
    const r = db.requests.find((x) => x.id === path.request_id && (x.sender === me.id || x.recipient === me.id));
    if (!r || r.status !== "pending") throw notFound();
    if (r.recipient !== me.id) throw forbidden("Only the person who received a request can answer it.");
    r.status = "declined";
  },
  "GET /connections": ({ db, me, scenario }) =>
    db.connections.filter((c) => c.ended_at === null && (c.a === me.id || c.b === me.id)).map((c) => connectionOut(db, c, me, scenario)),
  "GET /connections/{connection_id}": ({ db, me, path, scenario }) => connectionOut(db, myConnection(db, path.connection_id, me), me, scenario),
  "PUT /contact-shares/{connection_id}": ({ db, me, path, body, scenario }) => {
    const c = myConnection(db, path.connection_id, me);
    c.shares = c.shares.filter((id) => id !== me.id);
    if (body.share) c.shares.push(me.id);
    return connectionOut(db, c, me, scenario);
  },
  "POST /connections/{connection_id}/catch-ups": ({ db, me, path, body }) => {
    const c = myConnection(db, path.connection_id, me);
    checkCatchUpDate(c, me, body.on_date);
    if (c.catch_ups.filter((x) => x.author === me.id).length >= 100) {
      throw conflict("catch_up_limit", `You've reached 100 catch-ups with ${db.users[c.a === me.id ? c.b : c.a].display_name}. Delete one to add another.`);
    }
    const row = { id: newId(), author: me.id, on_date: body.on_date, rating: body.rating ?? null };
    c.catch_ups.push(row);
    return catchUpOut(row);
  },
  "PUT /connections/{connection_id}/catch-ups/{catch_up_id}": ({ db, me, path, body }) => {
    const c = myConnection(db, path.connection_id, me);
    const row = c.catch_ups.find((x) => x.id === path.catch_up_id && x.author === me.id);
    if (!row) throw notFound();
    checkCatchUpDate(c, me, body.on_date, row.id);
    Object.assign(row, { on_date: body.on_date, rating: body.rating ?? null });
    return catchUpOut(row);
  },
  "DELETE /connections/{connection_id}/catch-ups/{catch_up_id}": ({ db, me, path }) => {
    const c = myConnection(db, path.connection_id, me);
    const row = c.catch_ups.find((x) => x.id === path.catch_up_id && x.author === me.id);
    if (!row) throw notFound();
    c.catch_ups = c.catch_ups.filter((x) => x !== row);
  },
  "POST /connections/{connection_id}/remove": ({ db, me, path }) => {
    const c = myConnection(db, path.connection_id, me);
    c.ended_at = iso();
    c.shares = [];
    for (const x of c.catch_ups) if (x.author === me.id) x.on_date = x.rating = null;
    deleteAllMine(db, me, c.id);
    for (const r of db.requests) {
      const between = [r.sender, r.recipient].every((u) => u === c.a || u === c.b);
      if (between && (r.status === "pending" || r.status === "declined")) r.status = "withdrawn";
    }
  },
  ...journalHandlers,
  "GET /blocks": ({ db, me }) =>
    db.blocks.filter((b) => b.blocker === me.id).map((b) => ({ person: ref(db.users[b.blocked]), created_at: b.created_at })),
  "POST /blocks": ({ db, me, body }) => {
    const other = user(db, body.user_id);
    let block = db.blocks.find((b) => b.blocker === me.id && b.blocked === other.id);
    if (!block) {
      block = { blocker: me.id, blocked: other.id, created_at: iso() };
      db.blocks.push(block);
      // A block closes pending requests between the two; the connection stays, without contacts.
      for (const r of db.requests) {
        const between = (r.sender === me.id && r.recipient === other.id) || (r.sender === other.id && r.recipient === me.id);
        if (between && r.status === "pending") r.status = "withdrawn";
      }
    }
    return { person: ref(other), created_at: block.created_at };
  },
  "DELETE /blocks/{user_id}": ({ db, me, path }) => {
    db.blocks = db.blocks.filter((b) => !(b.blocker === me.id && b.blocked === path.user_id));
  },
  "POST /reports": ({ db, me, body }) => {
    const subject = user(db, body.subject_id);
    if (!body.reason.trim()) throw invalid([{ field: "reason", message: "Say briefly what happened." }]);
    const report = { id: newId(), reporter: me.id, subject: subject.id, reason: body.reason.trim(), created_at: iso() };
    db.reports.unshift(report);
    return { id: report.id, created_at: report.created_at };
  },

  // --- circles ---
  "GET /circles": ({ db, me, query }) =>
    db.circles
      .filter((c) => query.faith_tagged == null || c.faith_tagged === query.faith_tagged)
      .filter((c) => query.community_tagged == null || c.community_tagged === query.community_tagged)
      .map((c) => circleCard(c, me))
      .filter((c) => !query.mine || c.my_membership !== "none" || c.i_am_facilitator),
  /** Mirrors backend `circles.create()` and its route: admin guard (403), then the
   * `CircleCreate` field rules (422 with fields), then the facilitator lookup (404), then the
   * "label needs its tag" rules (422 without fields). The facilitator becomes a member
   * through `memberIds` (facilitators are members, 2026-11-21). */
  "POST /circles": ({ db, me, body }) => {
    adminOnly(me);
    const name = body.name.trim();
    const purpose = body.purpose.trim();
    const faithLabel = body.faith_context_label == null ? null : body.faith_context_label.trim();
    const communityLabel = body.community_label == null ? null : body.community_label.trim();
    const errors: S["FieldError"][] = [];
    const text = (field: string, value: string | null, max: number) => {
      if (value === null) return;
      if (value.length < 1) errors.push({ field, message: "String should have at least 1 character" });
      if (value.length > max) errors.push({ field, message: `String should have at most ${max} characters` });
    };
    text("name", name, 80);
    text("purpose", purpose, 400);
    text("faith_context_label", faithLabel, 40);
    text("community_label", communityLabel, 40);
    const tags = body.tags ?? [];
    if (tags.length > 6) errors.push({ field: "tags", message: `List should have at most 6 items after validation, not ${tags.length}` });
    if (errors.length) throw invalid(errors);
    user(db, body.facilitator_id);
    if (faithLabel && !body.faith_tagged) throw new MockError(422, "validation_error", "A faith label needs the faith tag turned on.");
    if (communityLabel && !body.community_tagged) throw new MockError(422, "validation_error", "A community label needs its tag turned on.");
    const created: MockCircle = {
      id: newId(), name, purpose, tags,
      admission_policy: body.admission_policy ?? "approval", member_list_visibility: body.member_list_visibility ?? "members",
      meeting_mode: body.meeting_mode ?? null, area: body.area ?? null,
      faith_tagged: !!body.faith_tagged, faith_context_label: faithLabel,
      community_tagged: !!body.community_tagged, community_label: communityLabel,
      facilitators: [body.facilitator_id], members: [], applicants: [],
    };
    db.circles.push(created);
    return circleDetail(db, created, me);
  },
  "GET /circles/{circle_id}": ({ db, me, path }) => circleDetail(db, circle(db, path.circle_id), me),
  "PATCH /circles/{circle_id}": ({ db, me, path, body }) => {
    const c = managedCircle(db, path.circle_id, me);
    const next = { ...c };
    for (const [key, value] of Object.entries(body)) {
      if (value !== null && value !== undefined) Object.assign(next, { [key]: value });
    }
    if (body.faith_context_label === null || next.faith_tagged === false) next.faith_context_label = body.faith_context_label ?? null;
    if (body.community_label === null || next.community_tagged === false) next.community_label = body.community_label ?? null;
    if (next.faith_context_label && !next.faith_tagged) {
      throw invalid([{ field: "faith_context_label", message: "A faith label needs the faith tag turned on." }]);
    }
    if (next.community_label && !next.community_tagged) {
      throw invalid([{ field: "community_label", message: "A community label needs its tag turned on." }]);
    }
    if (!next.name.trim()) throw invalid([{ field: "name", message: "Give the circle a name." }]);
    if (!next.purpose.trim()) throw invalid([{ field: "purpose", message: "Say what the circle is for." }]);
    Object.assign(c, next);
    return circleDetail(db, c, me);
  },
  "POST /circles/{circle_id}/join": ({ db, me, path }) => {
    const c = circle(db, path.circle_id);
    // A facilitator is already a member: no-op (operator decision 2026-11-21).
    if (membership(c, me.id) === "none") {
      if (c.admission_policy === "open") c.members.push(me.id);
      else c.applicants.push({ user_id: me.id, applied_at: iso() });
    }
    // Joining writes a membership only; nothing is added to the profile (MN-004).
    return { circle_id: c.id, membership: membership(c, me.id) };
  },
  "DELETE /circles/{circle_id}/membership": ({ db, me, path }) => {
    const c = circle(db, path.circle_id);
    if (c.facilitators.includes(me.id)) {
      throw conflict("facilitator_cannot_leave", "You facilitate this circle, so you can't leave it.");
    }
    c.members = c.members.filter((id) => id !== me.id);
    c.applicants = c.applicants.filter((a) => a.user_id !== me.id);
  },
  "GET /circles/{circle_id}/applications": ({ db, me, path }) =>
    applicantsOf(managedCircle(db, path.circle_id, me)).map((a) => ({
      user_id: a.user_id, applied_at: a.applied_at,
      display_name: db.users[a.user_id].display_name, stage: db.users[a.user_id].stage,
    })),
  "POST /circles/{circle_id}/applications/{user_id}/approve": ({ db, me, path }) => {
    const c = managedCircle(db, path.circle_id, me);
    if (ownMembership(c, path.user_id) !== "applicant") throw notFound();
    c.applicants = c.applicants.filter((a) => a.user_id !== path.user_id);
    c.members.push(path.user_id);
    return { circle_id: c.id, membership: "member" };
  },
  "POST /circles/{circle_id}/applications/{user_id}/decline": ({ db, me, path }) => {
    const c = managedCircle(db, path.circle_id, me);
    if (ownMembership(c, path.user_id) !== "applicant") throw notFound();
    c.applicants = c.applicants.filter((a) => a.user_id !== path.user_id);
  },
  "GET /circles/{circle_id}/members/{user_id}/matching-fields": ({ db, me, path }) => {
    const c = circle(db, path.circle_id);
    const isFacilitator = c.facilitators.includes(me.id);
    if (!isFacilitator && !me.is_admin) throw forbidden("Only this circle's facilitator can view these fields.");
    // Own membership row only: facilitation widens no staff access (MD-022).
    if (isFacilitator && ownMembership(c, path.user_id) === "none") throw notFound();
    return matchingFields(db, me, user(db, path.user_id), isFacilitator ? "facilitator" : "admin", c.id);
  },

  // --- events ---
  "GET /events": ({ db, me, query }) =>
    db.events
      .filter((e) => e.state === "approved")
      .filter((e) => (query.when === "upcoming" ? !ended(e) : query.when === "past" ? ended(e) : true))
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
      .map((e) => eventCard(db, e, me)),
  "GET /events/mine": ({ db, me }) =>
    db.events
      .filter((e) => canManageEvent(e, me))
      .sort((a, b) => b.starts_at.localeCompare(a.starts_at))
      .map((e) => eventCard(db, e, me)),
  "POST /events": ({ db, me, body }) => {
    if (!me.is_organiser) throw forbidden("Only organisers can create events.");
    const created: MockEvent = {
      id: newId(), organiser: me.id, co_hosts: [], title: "", description: null, starts_at: body.starts_at,
      ends_at: body.ends_at, timezone: "Asia/Hong_Kong", mode: body.mode, state: "draft", venue_id: null,
      venue_text: null, capacity: null, price_amount: null, price_currency: null, includes: null, circle_id: null,
      added_after_event: false, approvals: [], registrations: [], attendance: {}, reconnect: [], code: null, attempts: {},
    };
    applyEvent(db, created, body);
    db.events.push(created);
    return eventDetail(db, created, me);
  },
  "GET /events/{event_id}": ({ db, me, path }) => eventDetail(db, visibleEvent(db, path.event_id, me), me),
  "PUT /events/{event_id}": ({ db, me, path, body }) => {
    const e = managedEvent(db, path.event_id, me);
    if (e.state === "submitted") throw conflict("not_editable", "Withdraw the submission before editing this event.");
    if (e.state !== "draft" && e.state !== "rejected") throw conflict("invalid_state", `This event is ${e.state}, so that isn't possible.`);
    applyEvent(db, e, body);
    e.state = "draft";
    return eventDetail(db, e, me);
  },
  "POST /events/{event_id}/submit": ({ db, me, path }) => {
    const e = organisedEvent(db, path.event_id, me);
    if (e.state !== "draft" && e.state !== "rejected") throw conflict("invalid_state", `This event is ${e.state}, so that isn't possible.`);
    e.state = "submitted";
    return eventDetail(db, e, me);
  },
  "POST /events/{event_id}/withdraw": ({ db, me, path }) => {
    const e = organisedEvent(db, path.event_id, me);
    if (e.state !== "submitted") throw conflict("invalid_state", `This event is ${e.state}, so that isn't possible.`);
    e.state = "draft";
    return eventDetail(db, e, me);
  },
  "POST /events/{event_id}/cancel": ({ db, me, path }) => {
    const e = visibleEvent(db, path.event_id, me);
    if (e.organiser !== me.id && !me.is_admin) throw forbidden("Only the organiser or the admin can cancel an event.");
    if (e.state !== "approved") throw conflict("invalid_state", "Only a published event can be cancelled.");
    e.state = "cancelled";
    return eventDetail(db, e, me);
  },
  "PUT /events/{event_id}/co-hosts/{user_id}": ({ db, me, path }) => {
    const e = organisedEvent(db, path.event_id, me);
    user(db, path.user_id);
    if (path.user_id !== e.organiser && !e.co_hosts.includes(path.user_id)) e.co_hosts.push(path.user_id);
    return eventDetail(db, e, me);
  },
  "DELETE /events/{event_id}/co-hosts/{user_id}": ({ db, me, path }) => {
    const e = organisedEvent(db, path.event_id, me);
    e.co_hosts = e.co_hosts.filter((id) => id !== path.user_id);
    return eventDetail(db, e, me);
  },
  "POST /events/{event_id}/registrations": ({ db, me, path }) => {
    const e = publishedEvent(db, path.event_id, me);
    if (ended(e)) throw conflict("event_ended", "This event has ended. Were you there? Use I was there.");
    // Registration is its own fact: no consent, attendance or membership changes (MN-007).
    if (!e.registrations.some((r) => r.user_id === me.id)) e.registrations.push({ user_id: me.id, at: iso() });
    return { event_id: e.id, registered: true };
  },
  "DELETE /events/{event_id}/registrations/me": ({ db, me, path }) => {
    const e = publishedEvent(db, path.event_id, me);
    e.registrations = e.registrations.filter((r) => r.user_id !== me.id);
    return { event_id: e.id, registered: false };
  },
  "GET /events/{event_id}/attendance": ({ db, me, path }) => hostAttendance(db, managedEvent(db, path.event_id, me)),
  "PUT /events/{event_id}/attendance": ({ db, me, path, body }) => {
    const e = managedEvent(db, path.event_id, me);
    if (e.state !== "approved") throw conflict("invalid_state", "Attendance opens once the event is published.");
    if (!started(e)) throw conflict("event_not_started", "Attendance opens when the event starts.");
    const known = e.registrations.some((r) => r.user_id === body.user_id) || e.attendance[body.user_id];
    if (!known) throw notFound("That person isn't on this event's list.");
    setAttendance(e, body.user_id, body.attended ? "confirmed" : "none", body.attended ? "organiser" : null);
    return hostAttendance(db, e);
  },
  "POST /events/{event_id}/attendance-claims": ({ db, me, path }) => {
    const e = publishedEvent(db, path.event_id, me);
    if (!started(e)) throw conflict("event_not_started", "This event hasn't started yet.");
    const current = e.attendance[me.id]?.status ?? "none";
    if (current === "none" || current === "declined") {
      setAttendance(e, me.id, "claimed", null);
      Object.assign(e.attendance[me.id], { claim_id: newId(), claimed_at: iso() });
    }
    const a = e.attendance[me.id];
    return { event_id: e.id, attendance: a.status, attendance_source: a.status === "confirmed" ? a.source : null };
  },
  "DELETE /events/{event_id}/attendance-claims/me": ({ db, me, path }) => {
    const e = publishedEvent(db, path.event_id, me);
    if (e.attendance[me.id]?.status === "claimed") setAttendance(e, me.id, "none", null);
    const a = e.attendance[me.id];
    return { event_id: e.id, attendance: a?.status ?? "none", attendance_source: a?.status === "confirmed" ? a.source : null };
  },
  "POST /events/{event_id}/attendance-claims/{claim_id}/approve": ({ db, me, path }) => {
    const e = managedEvent(db, path.event_id, me);
    const entry = Object.entries(e.attendance).find(([, a]) => a.claim_id === path.claim_id && a.status === "claimed");
    if (!entry) throw notFound();
    setAttendance(e, entry[0], "confirmed", "claim");
    return hostAttendance(db, e);
  },
  "POST /events/{event_id}/attendance-claims/{claim_id}/decline": ({ db, me, path }) => {
    const e = managedEvent(db, path.event_id, me);
    const entry = Object.entries(e.attendance).find(([, a]) => a.claim_id === path.claim_id && a.status === "claimed");
    if (!entry) throw notFound();
    setAttendance(e, entry[0], "declined", null);
    return hostAttendance(db, e);
  },
  "POST /events/{event_id}/checkin": ({ db, me, path, body }) => {
    const e = publishedEvent(db, path.event_id, me);
    if (!started(e)) throw conflict("event_not_started", "This event hasn't started yet.");
    const attempts = (e.attempts[me.id] ?? []).filter((t) => Date.parse(t) > Date.now() - HOUR);
    e.attempts[me.id] = attempts;
    if (attempts.length >= 5) {
      throw new MockError(429, "rate_limited", "Too many tries. Try again later.", { retry_at: iso(Date.parse(attempts[0]) + HOUR) });
    }
    const wrong = () => {
      attempts.push(iso());
      return new MockError(422, "code_invalid", "That code didn't work. Check with the host for the current code.");
    };
    if (!e.code?.active) throw wrong();
    if (Date.parse(e.code.valid_until) < Date.now()) throw new MockError(422, "code_expired", "This event's code has expired.");
    if (e.code.value !== body.code.trim().toUpperCase()) throw wrong();
    setAttendance(e, me.id, "confirmed", "code");
    return { event_id: e.id, attendance: "confirmed", attendance_source: "code" };
  },
  "PUT /events/{event_id}/checkin-code": ({ db, me, path }) => {
    const e = managedEvent(db, path.event_id, me);
    if (e.state !== "approved") throw conflict("invalid_state", "The event code is available once the event is published.");
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const value = Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => alphabet[n % alphabet.length]).join("");
    e.code = { value, active: true, valid_until: iso(Date.parse(e.ends_at) + 7 * DAY) };
    // The code is returned once, here; the attendance view only says whether one is active.
    return { code: value, active: true, valid_until: e.code.valid_until };
  },
  "DELETE /events/{event_id}/checkin-code": ({ db, me, path }) => {
    const e = managedEvent(db, path.event_id, me);
    if (e.code) e.code.active = false;
  },
  "GET /events/{event_id}/reconnect": ({ db, me, path }) => {
    const e = publishedEvent(db, path.event_id, me);
    // No attendee data without confirmed attendance (CR-017).
    if (e.attendance[me.id]?.status !== "confirmed") throw notFound();
    if (!ended(e)) throw conflict("event_not_ended", "Reconnection opens after the event ends.");
    if (!e.reconnect.includes(me.id)) throw forbidden("Opt in to see who else from this event opted in.", "reconnect_not_opted_in");
    return {
      event_id: e.id,
      people: e.reconnect.filter((id) => id !== me.id && !isBlocked(db, me.id, id)).map((id) => personCard(db, me.id, db.users[id])),
    };
  },
  "PUT /events/{event_id}/reconnect-consent": ({ db, me, path, body }) => {
    const e = publishedEvent(db, path.event_id, me);
    if (e.attendance[me.id]?.status !== "confirmed") throw notFound();
    if (!ended(e)) throw conflict("event_not_ended", "Reconnection opens after the event ends.");
    e.reconnect = e.reconnect.filter((id) => id !== me.id);
    if (body.opted_in) e.reconnect.push(me.id);
    return eventDetail(db, e, me);
  },
  "GET /venues": ({ db }) => [...db.venues].sort((a, b) => a.name.localeCompare(b.name)),

  // --- admin ---
  "GET /admin/events/queue": ({ db, me }) => {
    adminOnly(me);
    return db.events.filter((e) => e.state === "submitted").map((e) => eventDetail(db, e, me));
  },
  "POST /admin/events/{event_id}/decision": ({ db, me, path, body }) => {
    adminOnly(me);
    const e = db.events.find((x) => x.id === path.event_id);
    if (!e) throw notFound("We couldn't find that event.");
    if (e.state !== "submitted") throw conflict("invalid_state", "Only a submitted event can be decided.");
    // The only place an event becomes approved, always with a decision record (CR-014).
    e.state = body.decision === "approve" ? "approved" : "rejected";
    e.approvals.push({ admin: me.id, decided_at: iso(), decision: body.decision, reason: body.reason?.trim() || null });
    return eventDetail(db, e, me);
  },
  "GET /admin/reports": ({ db, me }) => {
    adminOnly(me);
    return db.reports.map((r) => ({
      id: r.id, created_at: r.created_at, reason: r.reason,
      reporter: ref(db.users[r.reporter]), subject: ref(db.users[r.subject]),
    }));
  },
  "POST /admin/venues": ({ db, me, body }) => {
    adminOnly(me);
    if (!body.name.trim()) throw invalid([{ field: "name", message: "Give the venue a name." }]);
    const venue: S["Venue"] = {
      id: newId(), name: body.name.trim(), area: body.area || null, address_hint: body.address_hint || null,
      capacity: body.capacity ?? null, notes: body.notes || null, synthetic: true,
    };
    db.venues.push(venue);
    return venue;
  },
  "PUT /admin/venues/{venue_id}": ({ db, me, path, body }) => {
    adminOnly(me);
    const venue = db.venues.find((v) => v.id === path.venue_id);
    if (!venue) throw notFound("We couldn't find that venue.");
    if (!body.name.trim()) throw invalid([{ field: "name", message: "Give the venue a name." }]);
    Object.assign(venue, {
      name: body.name.trim(), area: body.area || null, address_hint: body.address_hint || null,
      capacity: body.capacity ?? null, notes: body.notes || null,
    });
    return venue;
  },
  "DELETE /admin/venues/{venue_id}": ({ db, me, path }) => {
    adminOnly(me);
    if (!db.venues.some((v) => v.id === path.venue_id)) throw notFound("We couldn't find that venue.");
    db.venues = db.venues.filter((v) => v.id !== path.venue_id);
    for (const e of db.events) if (e.venue_id === path.venue_id) e.venue_id = null;
  },
  "GET /admin/users": ({ db, me }) => {
    adminOnly(me);
    return Object.values(db.users).map((u) => ({ id: u.id, display_name: u.display_name, stage: u.stage, roles: roles(db, u) }));
  },
  "PUT /admin/users/{user_id}/roles": ({ db, me, path, body }) => {
    adminOnly(me);
    const u = user(db, path.user_id);
    u.is_organiser = body.organiser;
    return { id: u.id, display_name: u.display_name, stage: u.stage, roles: roles(db, u) };
  },
  "GET /admin/users/{user_id}/matching-fields": ({ db, me, path }) => {
    adminOnly(me);
    return matchingFields(db, me, user(db, path.user_id), "admin", null);
  },
  "GET /admin/access-log": ({ db, me }) => {
    adminOnly(me);
    return db.accessLog;
  },
  "GET /admin/metrics": ({ db, me }) => {
    adminOnly(me);
    return metrics(db);
  },
};
