import type { S } from "../types";
import { conflict, MockError, notFound, type Handlers, type Scenario } from "./fetch";
import { INTERESTS, label, U, type MockDb, type MockUser } from "./seed";

/**
 * Mock journal (PRD v1.3 slice 1), mirroring backend/app/services/journal.py and prep_card.py.
 *
 * No note or item text goes into device storage (ux.md §10.3), and the rest of the mock lives in
 * sessionStorage. So text stays in this module: a reload brings the seeded rows back, less those
 * deleted and with ticks kept, and drops rows typed since. The backend seed has no journal rows.
 */

type Connection = MockDb["connections"][number];
interface Row {
  id: string;
  kind: "note" | "item";
  author: string;
  connection: string;
  created_at: string;
  updated_at: string;
  done_at: string | null;
  text: string | null;
}

const NOTE_MAX = 4000;
const ITEM_MAX = 280;
const NOTES = 200;
const OPEN_ITEMS = 50;
const DAY = 86_400_000;
const iso = (ms = Date.now()) => new Date(ms).toISOString();

type Seed = [kind: Row["kind"], author: string, daysAfterConnecting: number, text: string | null, doneDay?: number];
const SEEDS: Record<"samLily" | "samGrace", Seed[]> = {
  samLily: [
    ["note", U.sam, 0.2, "Met at the coffee table. Planning a tutoring service for low-income families, still deciding between two districts."],
    ["note", U.sam, 2, "Two centres said yes to a trial.\nWants printed workbooks and asked who we use.\n想找一位懂政府資助的導師。"],
    ["note", U.sam, 4, "Asked about shared classrooms. Follow up with the landlord contact in Sai Ying Pun; the rent looked high for weekday evenings but there may be a weekend-only rate, and the trial families are mostly free on Saturdays. Check whether the insurance covers volunteers as well as staff."],
    ["item", U.sam, 2, "Send the supplier contact for printed workbooks"],
    ["item", U.sam, 4, "Introduce someone who has applied for a social grant"],
    ["item", U.sam, 0.3, "Share the grant link", 1],
    ["note", U.lily, 1, "Sam offered to look at my costs. Very direct, which helps."],
    ["item", U.lily, 1, "Send Sam the cost sheet"],
  ],
  samGrace: [
    ["note", U.sam, 1, "Talked about youth hiring and what a first job should teach."],
    ["note", U.sam, 20, "Grace is stepping back from mentoring this year."],
    ["item", U.sam, 20, "Return the book on social enterprises"],
  ],
};

export type MockCatchUp = Connection["catch_ups"][number];
/** The reader's own entries, newest date first. The other person's are never sent (CR-029). */
export const ownCatchUps = (c: Connection, me: MockUser) =>
  c.catch_ups.filter((x) => x.author === me.id).sort((a, b) => (b.on_date ?? "").localeCompare(a.on_date ?? ""));

let rows: Row[] | null = null;

/** Built once per page load from the seed, then kept in memory. */
function all(db: MockDb, scenario: Scenario): Row[] {
  if (rows) return rows;
  const built: Row[] = [];
  const add = (c: Connection | undefined, seeds: Seed[], group: string) => c && seeds.forEach(([kind, author, day, text, doneDay], i) => {
    const at = iso(Date.parse(c.connected_at) + day * DAY);
    built.push({
      id: `${group}-${i}`, kind, author, connection: c.id, created_at: at, updated_at: at, text,
      done_at: doneDay === undefined ? null : iso(Date.parse(c.connected_at) + doneDay * DAY),
    });
  });
  const [samLily, samGrace] = db.connections;
  add(samLily, SEEDS.samLily, "seed-sl");
  add(samGrace, SEEDS.samGrace, "seed-sg");
  if (scenario.journal === "limits") {
    add(samLily, Array.from({ length: 194 }, (_, i): Seed => ["note", U.sam, 0.1 + i / 1000, `Earlier note ${i + 1}.`]), "seed-many-notes");
    add(samLily, Array.from({ length: 47 }, (_, i): Seed => ["item", U.sam, 0.1 + i / 1000, `Earlier item ${i + 1}`]), "seed-many-items");
  }
  if (scenario.journal === "unreadable") add(samLily, [["note", U.sam, 4.5, null], ["item", U.sam, 4.5, null]], "seed-unreadable");
  rows = built
    .filter((r) => !db.journal.deleted.includes(r.id))
    .map((r) => (r.id in db.journal.done ? { ...r, done_at: db.journal.done[r.id] } : r));
  return rows;
}

function mine(db: MockDb, me: MockUser, connection: string, scenario: Scenario) {
  const own = all(db, scenario).filter((r) => r.author === me.id && r.connection === connection);
  const notes = own.filter((r) => r.kind === "note").sort((a, b) => b.created_at.localeCompare(a.created_at));
  const items = own.filter((r) => r.kind === "item").sort((a, b) => a.created_at.localeCompare(b.created_at));
  const done = items.filter((r) => r.done_at).sort((a, b) => b.done_at!.localeCompare(a.done_at!));
  return { notes, open: items.filter((r) => !r.done_at), items: [...items.filter((r) => !r.done_at), ...done] };
}

const otherOf = (db: MockDb, c: Connection, me: MockUser) => db.users[c.a === me.id ? c.b : c.a];
/** My own block only, never theirs: a block is not revealed (AC-027). */
const hidden = (db: MockDb, c: Connection, me: MockUser) =>
  db.blocks.some((b) => b.blocker === me.id && b.blocked === otherOf(db, c, me).id);

function active(db: MockDb, id: string, me: MockUser) {
  const c = db.connections.find((x) => x.id === id && x.ended_at === null && (x.a === me.id || x.b === me.id));
  if (!c) throw notFound();
  return c;
}
function writable(db: MockDb, id: string, me: MockUser) {
  const c = active(db, id, me);
  refuseIfHidden(db, c, me);
  return c;
}
function refuseIfHidden(db: MockDb, c: Connection, me: MockUser) {
  if (!hidden(db, c, me)) return;
  throw conflict("blocked_by_you", `You blocked ${otherOf(db, c, me).display_name}, so your notes about them are hidden. Unblock to see them again.`);
}
function ownRow(db: MockDb, me: MockUser, kind: Row["kind"], connection: string, id: string, scenario: Scenario) {
  const row = all(db, scenario).find((r) => r.id === id && r.kind === kind && r.author === me.id && r.connection === connection);
  if (!row) throw notFound();
  return row;
}
function drop(db: MockDb, gone: Row[]) {
  db.journal.deleted.push(...gone.map((r) => r.id));
  rows = (rows ?? []).filter((r) => !gone.includes(r));
}
const tooLong = (text: string, max: number, code: string) => {
  const n = [...text].length;
  if (n > max) throw new MockError(422, code, `Keep it under ${max.toLocaleString("en-GB")} characters: ${n.toLocaleString("en-GB")} now.`);
};
function clean(text: string) {
  const out = text.trim();
  if (!out) throw new MockError(422, "validation_error", "Write something first.", { fields: [{ field: "text", message: "Write something first." }] });
  return out;
}
function checkOpenItems(db: MockDb, me: MockUser, c: Connection, scenario: Scenario) {
  if (mine(db, me, c.id, scenario).open.length >= OPEN_ITEMS) {
    throw conflict("item_limit", `You have ${OPEN_ITEMS} open items with ${otherOf(db, c, me).display_name}. Finish or delete one first.`);
  }
}

const noteOut = (r: Row): S["JournalNote"] => ({
  id: r.id, text: r.text, unreadable: r.text === null, created_at: r.created_at,
  edited_at: r.updated_at > r.created_at ? r.updated_at : null,
});
const itemOut = (r: Row): S["JournalItem"] => ({ ...noteOut(r), done: r.done_at !== null, done_at: r.done_at });

export function journalCounts(db: MockDb, me: MockUser, c: Connection, scenario: Scenario): S["JournalCounts"] {
  if (hidden(db, c, me)) return { notes: 0, open_items: 0, done_items: 0 };
  const own = mine(db, me, c.id, scenario);
  return { notes: own.notes.length, open_items: own.open.length, done_items: own.items.length - own.open.length };
}
/** Ending a connection deletes the remover's own rows. */
export function deleteAllMine(db: MockDb, me: MockUser, connection: string) {
  const gone = all(db, { ai: "ok", failWrites: 0 }).filter((r) => r.author === me.id && r.connection === connection);
  drop(db, gone);
  return gone.length;
}

const visible = (db: MockDb, me: MockUser, ended: boolean, scenario: Scenario) =>
  db.connections.filter((c) => (c.a === me.id || c.b === me.id) && (c.ended_at !== null) === ended && !hidden(db, c, me)
    && (!ended || all(db, scenario).some((r) => r.author === me.id && r.connection === c.id)));

// --- prep card wording, as in prep_card.py ---

const CHALLENGE_Q: Record<S["Challenge"], string> = {
  validating_idea: "How is validating the idea going?", finding_customers: "How is finding customers going?",
  pricing: "How is working out your pricing going?", cash_flow: "How is managing cash flow going?",
  raising_capital: "How is raising capital going?", hiring_team: "How is hiring your team going?",
  finding_cofounder: "How is finding a co-founder going?", time_management: "How is making time for everything going?",
  scaling_operations: "How is scaling your operations going?", going_digital: "How is going digital going?",
  licensing_regulation: "How is dealing with licensing and regulation going?",
  burnout_wellbeing: "How are you looking after yourself at the moment?",
  family_business_balance: "How is balancing family and business going?",
};
const LOOKING_Q: Record<S["LookingFor"], string> = {
  peer_support: "What kind of peer support would help most now?",
  accountability_partner: "Are you still looking for an accountability partner?",
  mentor: "Are you still looking for a mentor?", mentee: "Are you still looking for someone to mentor?",
  cofounder: "Are you still looking for a co-founder?", collaborators: "Are you still looking for collaborators?",
  customer_intros: "Which customers would you most like to be introduced to?",
  investor_intros: "Which investors would you most like to be introduced to?",
  learning_group: "Are you still looking for a learning group?", fellowship: "Are you still looking for fellowship?",
};
const LONG_DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "Asia/Hong_Kong" });
const FULL_DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Hong_Kong" });
const entry = (text: string, more: Partial<S["PrepEntry"]> = {}): S["PrepEntry"] =>
  ({ text, label: null, note_id: null, item_id: null, noted_at: null, cut: false, ...more });

function prepCard(db: MockDb, me: MockUser, c: Connection, scenario: Scenario): S["PrepCard"] {
  const other = otherOf(db, c, me);
  const name = other.display_name;
  const own = mine(db, me, c.id, scenario);
  const latest = ownCatchUps(c, me)[0];
  const met = latest?.on_date ? `You met on ${LONG_DAY.format(new Date(`${latest.on_date}T00:00:00`))}` : "You met";
  const last = !latest
    ? `You connected on ${LONG_DAY.format(new Date(c.connected_at))}. You haven't logged a catch-up yet.`
    : latest.rating !== null ? `${met}, and rated it ${latest.rating} of 5.` : `${met}.`;
  const quotes = own.notes.filter((n) => n.text !== null).slice(0, 3).map((n) => {
    const chars = [...n.text!];
    const cut = chars.length > 220;
    return entry(cut ? `${chars.slice(0, 220).join("").trimEnd()}…` : n.text!, { label: "From your note", note_id: n.id, noted_at: n.created_at, cut });
  });
  const open = own.open.filter((i) => i.text !== null);
  const shown = (f: S["ProfileField"]) => other.visibility[f] === "public";
  const profile = [
    ...(shown("challenges") ? other.fields.challenges ?? [] : []).map((v) => CHALLENGE_Q[v]),
    ...(shown("looking_for") ? other.fields.looking_for ?? [] : []).map((v) => LOOKING_Q[v]),
  ].map((q) => entry(q));
  const ownQ = open.slice(0, 2).map((i) => entry(`Did this happen: ${i.text}`, { label: "From your open items", item_id: i.id }));
  const sections: S["PrepSection"][] = [{ key: "last_time", title: "Last time", entries: [entry(last)], more: 0 }];
  if (quotes.length) sections.push({ key: "notes", title: "From your note", entries: quotes, more: 0 });
  if (open.length) {
    sections.push({
      key: "open_items", title: "From your open items", more: Math.max(0, open.length - 5),
      entries: open.slice(0, 5).map((i) => entry(i.text!, { label: "From your open items", item_id: i.id })),
    });
  }
  sections.push({
    key: "questions", title: "Questions you could ask", more: 0,
    entries: [...ownQ, ...profile.slice(0, 3 - ownQ.length), entry("What would make the next month a good one for you?")],
  });
  return {
    mode: "template", title: `Before you meet ${name}`, sections,
    empty_note: quotes.length || open.length ? null : "Nothing noted yet. Write a line after you meet.",
    footer: `Put together from your notes, your catch-ups and what ${name} shows on this page.`,
    used: { notes: quotes.length, items: Math.min(open.length, 5), cut: quotes.some((q) => q.cut) },
  };
}

// --- export: the same allowlist as JournalFile ---

function exportFile(db: MockDb, me: MockUser, scenario: Scenario): S["JournalFile"] {
  const exported = (r: Row): S["ExportNote"] => {
    const n = noteOut(r);
    return { text: n.text, unreadable: n.unreadable, created_at: n.created_at, edited_at: n.edited_at };
  };
  const connections = [...visible(db, me, false, scenario), ...visible(db, me, true, scenario)].map((c) => {
    const own = mine(db, me, c.id, scenario);
    return {
      display_name: otherOf(db, c, me).display_name, connected_at: c.connected_at, ended_at: c.ended_at,
      notes: own.notes.map(exported),
      items: own.items.map((r) => ({ ...exported(r), done: r.done_at !== null, done_at: r.done_at })),
      catch_ups: ownCatchUps(c, me).map((x) => ({ on_date: x.on_date, rating: x.rating })),
    };
  });
  return { exported_at: iso(), connections: connections.filter((c) => c.notes.length || c.items.length || c.catch_ups.length) };
}
function markdown(file: S["JournalFile"]) {
  const day = (t: string) => FULL_DAY.format(new Date(t));
  const out = ["# My journal", "", `Exported ${day(file.exported_at)}.`];
  for (const c of file.connections) {
    out.push("", `## ${c.display_name}`, "", `Connected ${day(c.connected_at)}${c.ended_at ? `, ended ${day(c.ended_at)}` : ""}.`);
    if (c.catch_ups.length) out.push("", "### Catch-ups", "", ...c.catch_ups.map((x) => `- ${x.on_date ? day(`${x.on_date}T00:00:00`) : "Date not recorded"}${x.rating ? `, rated ${x.rating} of 5` : ""}`));
    if (c.items.length) out.push("", "### Open items", "", ...c.items.map((i) => `- [${i.done ? "x" : " "}] ${i.text ?? "(This can't be opened.)"} (${day(i.created_at)})`));
    if (c.notes.length) out.push("", "### Notes", ...c.notes.flatMap((n) => ["", `${day(n.created_at)}:`, "", (n.text ?? "(This can't be opened.)").split("\n").map((l) => `> ${l}`).join("\n")]));
  }
  return `${out.join("\n")}\n`;
}

type JournalOps =
  | "GET /connections/{connection_id}/journal" | "POST /connections/{connection_id}/notes"
  | "PUT /connections/{connection_id}/notes/{note_id}" | "DELETE /connections/{connection_id}/notes/{note_id}"
  | "POST /connections/{connection_id}/items" | "PUT /connections/{connection_id}/items/{item_id}"
  | "DELETE /connections/{connection_id}/items/{item_id}" | "GET /connections/{connection_id}/prep"
  | "GET /journal/past" | "DELETE /journal/past/{connection_id}" | "GET /journal/reflection" | "POST /journal/export";

export const journalHandlers: Pick<Handlers, JournalOps> = {
  "GET /connections/{connection_id}/journal": ({ db, me, path, scenario }) => {
    const c = active(db, path.connection_id, me);
    const own = mine(db, me, c.id, scenario);
    const isHidden = hidden(db, c, me);
    return {
      connection_id: c.id, hidden_by_my_block: isHidden,
      notes: isHidden ? [] : own.notes.map(noteOut), items: isHidden ? [] : own.items.map(itemOut),
      totals: { notes: own.notes.length, items: own.items.length },
    };
  },
  "POST /connections/{connection_id}/notes": ({ db, me, path, body, scenario }) => {
    const c = writable(db, path.connection_id, me);
    const text = clean(body.text);
    tooLong(text, NOTE_MAX, "note_too_long");
    if (mine(db, me, c.id, scenario).notes.length >= NOTES) {
      throw conflict("note_limit", `You've reached ${NOTES} notes about ${otherOf(db, c, me).display_name}. Delete one to add another.`);
    }
    const at = iso();
    const row: Row = { id: crypto.randomUUID(), kind: "note", author: me.id, connection: c.id, created_at: at, updated_at: at, done_at: null, text };
    rows!.push(row);
    return noteOut(row);
  },
  "PUT /connections/{connection_id}/notes/{note_id}": ({ db, me, path, body, scenario }) => {
    const c = writable(db, path.connection_id, me);
    const row = ownRow(db, me, "note", c.id, path.note_id, scenario);
    if (row.text === null) throw conflict("unreadable", "This can't be opened, so it can't be changed.");
    const text = clean(body.text);
    tooLong(text, NOTE_MAX, "note_too_long");
    Object.assign(row, { text, updated_at: iso() });
    return noteOut(row);
  },
  "DELETE /connections/{connection_id}/notes/{note_id}": ({ db, me, path, scenario }) =>
    drop(db, [ownRow(db, me, "note", path.connection_id, path.note_id, scenario)]),
  "POST /connections/{connection_id}/items": ({ db, me, path, body, scenario }) => {
    const c = writable(db, path.connection_id, me);
    const text = clean(body.text);
    tooLong(text, ITEM_MAX, "item_too_long");
    checkOpenItems(db, me, c, scenario);
    const at = iso();
    const row: Row = { id: crypto.randomUUID(), kind: "item", author: me.id, connection: c.id, created_at: at, updated_at: at, done_at: null, text };
    rows!.push(row);
    return itemOut(row);
  },
  "PUT /connections/{connection_id}/items/{item_id}": ({ db, me, path, body, scenario }) => {
    const c = writable(db, path.connection_id, me);
    const row = ownRow(db, me, "item", c.id, path.item_id, scenario);
    if (row.text === null) throw conflict("unreadable", "This can't be opened, so it can't be changed.");
    const text = clean(body.text);
    tooLong(text, ITEM_MAX, "item_too_long");
    if (row.done_at && !body.done) checkOpenItems(db, me, c, scenario);
    if (text !== row.text) Object.assign(row, { text, updated_at: iso() });
    row.done_at = body.done ? row.done_at ?? iso() : null;
    db.journal.done[row.id] = row.done_at;
    return itemOut(row);
  },
  "DELETE /connections/{connection_id}/items/{item_id}": ({ db, me, path, scenario }) =>
    drop(db, [ownRow(db, me, "item", path.connection_id, path.item_id, scenario)]),
  "GET /connections/{connection_id}/prep": ({ db, me, path, scenario }) => {
    const c = active(db, path.connection_id, me);
    refuseIfHidden(db, c, me);
    return prepCard(db, me, c, scenario);
  },
  "GET /journal/past": ({ db, me, scenario }) =>
    visible(db, me, true, scenario).sort((a, b) => b.ended_at!.localeCompare(a.ended_at!)).map((c) => {
      const own = mine(db, me, c.id, scenario);
      return {
        connection_id: c.id, display_name: otherOf(db, c, me).display_name, connected_at: c.connected_at,
        ended_at: c.ended_at!, notes: own.notes.map(noteOut), items: own.items.map(itemOut),
      };
    }),
  "DELETE /journal/past/{connection_id}": ({ db, me, path, scenario }) => {
    all(db, scenario);
    const c = db.connections.find((x) => x.id === path.connection_id && x.ended_at !== null && (x.a === me.id || x.b === me.id));
    if (!c || !deleteAllMine(db, me, c.id)) throw notFound();
  },
  "GET /journal/reflection": ({ db, me, scenario }) => {
    const conns = visible(db, me, false, scenario);
    const reports = conns.flatMap((c) => ownCatchUps(c, me).map((f) => ({ f, other: otherOf(db, c, me) })));
    const rated = reports.filter((r) => r.f.rating !== null);
    const enjoyed = new Set(rated.filter((r) => r.f.rating! >= 4).map((r) => r.other));
    const order: string[] = INTERESTS; // ties follow the vocabulary, as on the server
    const tally = new Map<string, number>();
    for (const u of enjoyed) if (u.visibility.interests === "public") for (const t of u.fields.interests ?? []) tally.set(t, (tally.get(t) ?? 0) + 1);
    return {
      ratings: rated.length, catch_ups: reports.length,
      average_rating: rated.length ? Math.round((rated.reduce((n, r) => n + r.f.rating!, 0) / rated.length) * 10) / 10 : null,
      open_items: conns.reduce((n, c) => n + mine(db, me, c.id, scenario).open.length, 0),
      often_care_about: [...tally].sort((a, b) => b[1] - a[1] || order.indexOf(a[0]) - order.indexOf(b[0])).slice(0, 2).map(([value]) => ({ value, label: label(value) })),
    };
  },
  "POST /journal/export": ({ db, me, body, scenario }) => {
    const file = exportFile(db, me, scenario);
    if (!file.connections.length) throw conflict("nothing_to_export", "There's nothing to export yet.");
    const md = body.format === "md";
    return new Response(md ? markdown(file) : JSON.stringify(file, null, 2), {
      headers: {
        "content-type": `${md ? "text/markdown" : "application/json"}; charset=utf-8`,
        "content-disposition": `attachment; filename="my-journal-${iso().slice(0, 10)}.${body.format}"`,
        "cache-control": "no-store",
      },
    });
  },
};
