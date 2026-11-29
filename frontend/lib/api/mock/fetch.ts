import type { paths } from "../schema";
import type { S } from "../types";
import { DB_VERSION, seedDb, type MockDb, type MockUser } from "./seed";

/**
 * In-browser stand-in for the backend. `http.ts` hands every request here while
 * NEXT_PUBLIC_API_MODE is not "live". It answers with the same status codes, JSON bodies
 * and error envelope as the real API, and keeps its state in sessionStorage so a reload
 * behaves like a server session. Nothing here ships to a live build.
 */

// --- typing: every handler is checked against the generated OpenAPI types ---

type Method = "get" | "put" | "post" | "delete" | "patch";

export type OpKey = {
  [P in keyof paths]: {
    [M in Method]: paths[P][M] extends { responses: unknown } ? `${Uppercase<M>} ${P & string}` : never;
  }[Method];
}[keyof paths];

type OpOf<K> = K extends `${infer M} ${infer P extends keyof paths & string}`
  ? Lowercase<M> extends keyof paths[P]
    ? paths[P][Lowercase<M>]
    : never
  : never;

type Success = 200 | 201 | 204;
type OkBody<O> = O extends { responses: infer R }
  ? {
      [C in keyof R & Success]: R[C] extends { content: { "application/json": infer B } } ? B : void;
    }[keyof R & Success]
  : never;
type BodyOf<O> = O extends { requestBody: { content: { "application/json": infer B } } } ? B : undefined;
type ParamsOf<O, W extends "path" | "query"> = O extends { parameters: { [K in W]?: infer V } }
  ? NonNullable<V>
  : Record<string, never>;

export interface Ctx<K extends OpKey> {
  db: MockDb;
  /** The signed-in persona. Handlers that need one are wrapped with `signedIn`. */
  me: MockUser;
  path: ParamsOf<OpOf<K>, "path">;
  query: ParamsOf<OpOf<K>, "query">;
  body: BodyOf<OpOf<K>>;
  scenario: Scenario;
  signal: AbortSignal;
}

export type Handler<K extends OpKey> = (ctx: Ctx<K>) => OkBody<OpOf<K>> | Response | Promise<OkBody<OpOf<K>> | Response>;
/** Exhaustive: the build fails if an operation in openapi.json has no mock. */
export type Handlers = { [K in OpKey]: Handler<K> };

// --- errors: the backend envelope ---

export class MockError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly extra: Partial<S["ErrorBody"]> = {},
  ) {
    super(message);
  }
}
export const notFound = (message = "We couldn't find that.") => new MockError(404, "not_found", message);
export const forbidden = (message = "You can't do that.", code = "forbidden") =>
  new MockError(403, code, message);
export const conflict = (code: string, message: string) => new MockError(409, code, message);
export const invalid = (fields: S["FieldError"][]) =>
  new MockError(422, "validation_error", fields[0]?.message ?? "Check the highlighted fields.", { fields });

// --- scenarios: how a reviewer reaches the AI fallback and failed-save states ---

export type AiMode = "ok" | "slow" | "partial" | S["AiFallback"]["code"];
export interface Scenario {
  ai: AiMode;
  /** Number of upcoming write requests that fail (a 500 unless `failStatus` says otherwise). */
  failWrites: number;
  /** `?mock_fail_status=`: 403, 404, 422 or "network" instead of the default 500. */
  failStatus?: FailStatus;
  /** `?mock_fail_on=`: fail only this operation, e.g. "GET /admin/users" (reads included). */
  failOn?: string;
  /** `?mock_journal=`: near the limits (197 notes, 49 open items), or with a note that can't be opened. */
  journal?: JournalMode;
}
export type JournalMode = "ok" | "limits" | "unreadable";
const JOURNAL_MODES: JournalMode[] = ["ok", "limits", "unreadable"];
/** The named ones are journal refusals the screen normally prevents, e.g. after a change in another tab. */
type FailStatus = 403 | 404 | 422 | 500 | "network" | keyof typeof REFUSALS;
const REFUSALS: Record<"note_too_long" | "item_too_long" | "note_limit" | "item_limit" | "catch_up_limit", [status: number, message: string]> = {
  note_too_long: [422, "Keep it under 4,000 characters: 4,112 now."],
  item_too_long: [422, "Keep it under 280 characters: 281 now."],
  note_limit: [409, "You've reached 200 notes about Lily. Delete one to add another."],
  catch_up_limit: [409, "You've reached 100 catch-ups with Lily. Delete one to add another."],
  item_limit: [409, "You have 50 open items with Lily. Finish or delete one first."],
};
const FAIL_STATUSES: FailStatus[] = [403, 404, 422, 500, "network", "note_too_long", "item_too_long", "note_limit", "item_limit", "catch_up_limit"];
const AI_MODES: AiMode[] = ["ok", "slow", "partial", "ai_unavailable", "ai_timeout", "ai_budget_exhausted",
  "rate_limited", "no_candidates"];
const SCENARIO_KEY = "pc.mock.scenario";
const DB_KEY = "pc.mock.db";

function readScenario(): Scenario {
  let scenario: Scenario = { ai: "ok", failWrites: 0 };
  try {
    scenario = { ...scenario, ...JSON.parse(sessionStorage.getItem(SCENARIO_KEY) ?? "{}") };
  } catch {}
  const url = new URLSearchParams(window.location.search);
  const ai = url.get("mock_ai") as AiMode | null;
  const fail = url.get("mock_fail");
  let changed = false;
  if (ai && AI_MODES.includes(ai) && ai !== scenario.ai) {
    scenario.ai = ai;
    changed = true;
  }
  const journal = url.get("mock_journal") as JournalMode | null;
  if (journal && JOURNAL_MODES.includes(journal) && journal !== scenario.journal) {
    scenario.journal = journal;
    changed = true;
  }
  if (fail !== null && !consumedFail.has(window.location.href)) {
    consumedFail.add(window.location.href);
    scenario.failWrites = Number(fail) || 0;
    const status = url.get("mock_fail_status");
    const parsed = (Number(status) || status) as FailStatus;
    scenario.failStatus = FAIL_STATUSES.includes(parsed) ? parsed : undefined;
    scenario.failOn = url.get("mock_fail_on") ?? undefined;
    changed = true;
  }
  if (changed) sessionStorage.setItem(SCENARIO_KEY, JSON.stringify(scenario));
  return scenario;
}
const consumedFail = new Set<string>();

// --- state ---

let cache: MockDb | null = null;

function loadDb(): MockDb {
  if (new URLSearchParams(window.location.search).has("mock_reset") && !cache) {
    sessionStorage.removeItem(DB_KEY);
    sessionStorage.removeItem(SCENARIO_KEY);
  }
  if (cache) return cache;
  try {
    const stored = JSON.parse(sessionStorage.getItem(DB_KEY) ?? "null") as MockDb | null;
    if (stored?.version === DB_VERSION) return (cache = stored);
  } catch {}
  return (cache = seedDb(Date.now()));
}
function saveDb(db: MockDb) {
  try {
    sessionStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {}
}

// --- routing ---

const CREATED = new Set<OpKey>(["POST /blocks", "POST /circles", "POST /events", "POST /reports",
  "POST /requests", "POST /admin/venues", "POST /events/{event_id}/attendance-claims",
  "POST /connections/{connection_id}/notes", "POST /connections/{connection_id}/items",
  "POST /connections/{connection_id}/catch-ups"]);
const ARRAY_PARAMS = new Set(["stage", "interests", "challenges"]);
/** Reachable before a persona is chosen. */
const PUBLIC = new Set<OpKey>(["GET /session", "POST /session/demo-access", "DELETE /session", "GET /healthz"]);
const DEMO_ONLY = new Set<OpKey>(["GET /session/personas", "POST /session/persona"]);

let table: { key: OpKey; method: string; regex: RegExp; names: string[] }[] | null = null;
let handlers: Handlers | null = null;

async function routes() {
  if (!table || !handlers) {
    handlers = (await import("./handlers")).handlers;
    table = (Object.keys(handlers) as OpKey[])
      .map((key) => {
        const [method, pattern] = key.split(" ");
        const names: string[] = [];
        const source = pattern.replace(/\{(\w+)\}/g, (_, name: string) => {
          names.push(name);
          return "([^/]+)";
        });
        return { key, method, regex: new RegExp(`^${source}$`), names };
      })
      // Literal segments win over parameters: /events/mine before /events/{event_id}.
      .sort((a, b) => a.names.length - b.names.length);
  }
  return { table, handlers };
}

export function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException("Aborted", "AbortError"));
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    });
  });
}

const traceId = () => crypto.randomUUID().replaceAll("-", "");

function json(status: number, body: unknown) {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: body === undefined ? {} : { "content-type": "application/json" },
  });
}
/** The failure a reviewer asked for with `?mock_fail=N&mock_fail_status=…`. */
function forcedFailure(status: FailStatus | undefined): Error {
  if (typeof status === "string" && status in REFUSALS) {
    const [code, message] = REFUSALS[status as keyof typeof REFUSALS];
    return new MockError(code, status, message);
  }
  switch (status) {
    case "network":
      return new TypeError("Failed to fetch");
    case 403:
      return forbidden("Only the admin can do that.");
    case 404:
      return notFound();
    case 422:
      return invalid([{ field: "name", message: "The server didn't accept this name." }]);
    default:
      return new MockError(500, "internal_error", "Something went wrong on our side. Nothing was lost; please try again.");
  }
}

function errorResponse(e: MockError) {
  const error: S["ErrorBody"] = { code: e.code, message: e.message, fallback: null, trace_id: traceId(), ...e.extra };
  return json(e.status, { error } satisfies S["ErrorEnvelope"]);
}

export async function mockFetch(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const pathname = url.pathname.replace(/^\/api/, "");
  const method = request.method.toUpperCase();
  const { table, handlers } = await routes();
  const scenario = readScenario();
  const db = loadDb();

  await sleep(method === "GET" ? 120 : 220, request.signal);

  let match: RegExpExecArray | null = null;
  const route = table.find((r) => r.method === method && (match = r.regex.exec(pathname)));
  if (!route || !match) return errorResponse(notFound());

  const path: Record<string, string | number> = {};
  route.names.forEach((name, i) => {
    const raw = decodeURIComponent((match as RegExpExecArray)[i + 1]);
    path[name] = name === "number" ? Number(raw) : raw;
  });
  const query: Record<string, unknown> = {};
  for (const key of new Set(url.searchParams.keys())) {
    const values = url.searchParams.getAll(key).map((v) => (v === "true" ? true : v === "false" ? false : v));
    query[key] = ARRAY_PARAMS.has(key) ? values : values[0];
  }
  let body: unknown;
  if (method !== "GET" && method !== "DELETE") {
    const text = await request.text();
    body = text ? JSON.parse(text) : undefined;
  }

  try {
    const me = db.session.user_id ? db.users[db.session.user_id] : undefined;
    if (!PUBLIC.has(route.key)) {
      if (!db.session.demo_access) throw forbidden("Enter the demo access code first.", "demo_access_required");
      if (!DEMO_ONLY.has(route.key) && !me) throw new MockError(401, "not_signed_in", "Choose a persona to continue.");
    }
    const targeted = scenario.failOn
      ? route.key === scenario.failOn
      : method !== "GET" && !route.key.includes("/session");
    if (scenario.failWrites > 0 && targeted) {
      scenario.failWrites -= 1;
      sessionStorage.setItem(SCENARIO_KEY, JSON.stringify(scenario));
      throw forcedFailure(scenario.failStatus);
    }
    const handler = handlers[route.key] as (ctx: unknown) => unknown;
    const result = await handler({ db, me, path, query, body, scenario, signal: request.signal });
    if (method !== "GET") saveDb(db);
    if (result instanceof Response) return result;
    if (result === undefined) return json(204, undefined);
    return json(CREATED.has(route.key) ? 201 : 200, result);
  } catch (e) {
    if (e instanceof MockError) return errorResponse(e);
    throw e;
  }
}
