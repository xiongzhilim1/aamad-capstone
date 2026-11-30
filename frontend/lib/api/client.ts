import { http, unwrap } from "./http";
import type { S } from "./types";

/**
 * Typed API client: one function per backend operation (90 operations, 73 paths).
 * Request and response types come from `schema.d.ts`, generated from backend/openapi.json
 * by `npm run gen:api`. Screens import from here and never call `fetch` themselves.
 */

type Opts = { signal?: AbortSignal };
type DiscoverQuery = NonNullable<import("./schema").operations["discover"]["parameters"]["query"]>;
type CirclesQuery = NonNullable<import("./schema").operations["list_circles"]["parameters"]["query"]>;

export const api = {
  // --- session (two steps: demo access code, then a persona) ---
  getSession: () => unwrap(http.GET("/session")),
  enterDemoAccess: (access_code: string) =>
    unwrap(http.POST("/session/demo-access", { body: { access_code } })),
  listPersonas: () => unwrap(http.GET("/session/personas")),
  choosePersona: (persona_id: string) =>
    unwrap(http.POST("/session/persona", { body: { persona_id } })),
  endSession: () => unwrap(http.DELETE("/session")),
  healthz: () => unwrap(http.GET("/healthz")),

  // --- vocabulary and own profile ---
  getVocabulary: () => unwrap(http.GET("/vocabulary")),
  getMyProfile: () => unwrap(http.GET("/me/profile")),
  putMyProfile: (body: S["ProfileUpdate"]) => unwrap(http.PUT("/me/profile", { body })),
  putDirectoryConsent: (listed: boolean) =>
    unwrap(http.PUT("/me/directory-consent", { body: { listed } })),
  getProfileDraft: () => unwrap(http.GET("/me/profile/draft")),
  createProfileDraft: (text: string, o: Opts = {}) =>
    unwrap(http.POST("/me/profile/draft", { body: { text }, signal: o.signal })),
  acceptProfileDraft: (body: S["DraftAccept"]) =>
    unwrap(http.POST("/me/profile/draft/accept", { body })),
  discardProfileDraft: () => unwrap(http.DELETE("/me/profile/draft")),

  // --- discovery ---
  getDirectory: () => unwrap(http.GET("/directory")),
  discover: (query: DiscoverQuery, o: Opts = {}) =>
    unwrap(http.GET("/discover", { params: { query }, signal: o.signal })),
  suggest: (o: Opts = {}) => unwrap(http.POST("/suggestions", { signal: o.signal })),

  // --- requests, connections, contact sharing, blocks, reports ---
  listRequests: () => unwrap(http.GET("/requests")),
  sendRequest: (recipient_id: string) => unwrap(http.POST("/requests", { body: { recipient_id } })),
  withdrawRequest: (request_id: string) =>
    unwrap(http.DELETE("/requests/{request_id}", { params: { path: { request_id } } })),
  acceptRequest: (request_id: string) =>
    unwrap(http.POST("/requests/{request_id}/accept", { params: { path: { request_id } } })),
  declineRequest: (request_id: string) =>
    unwrap(http.POST("/requests/{request_id}/decline", { params: { path: { request_id } } })),
  listConnections: () => unwrap(http.GET("/connections")),
  getConnection: (connection_id: string) =>
    unwrap(http.GET("/connections/{connection_id}", { params: { path: { connection_id } } })),
  putContactShare: (connection_id: string, share: boolean) =>
    unwrap(
      http.PUT("/contact-shares/{connection_id}", { params: { path: { connection_id } }, body: { share } }),
    ),
  addCatchUp: (connection_id: string, body: S["CatchUpWrite"]) =>
    unwrap(http.POST("/connections/{connection_id}/catch-ups", { params: { path: { connection_id } }, body })),
  editCatchUp: (connection_id: string, catch_up_id: string, body: S["CatchUpWrite"]) =>
    unwrap(http.PUT("/connections/{connection_id}/catch-ups/{catch_up_id}", { params: { path: { connection_id, catch_up_id } }, body })),
  deleteCatchUp: (connection_id: string, catch_up_id: string) =>
    unwrap(http.DELETE("/connections/{connection_id}/catch-ups/{catch_up_id}", { params: { path: { connection_id, catch_up_id } } })),
  endConnection: (connection_id: string) =>
    unwrap(
      http.POST("/connections/{connection_id}/remove", { params: { path: { connection_id } }, body: { confirm: true } }),
    ),
  listBlocks: () => unwrap(http.GET("/blocks")),
  createBlock: (user_id: string) => unwrap(http.POST("/blocks", { body: { user_id } })),
  deleteBlock: (user_id: string) =>
    unwrap(http.DELETE("/blocks/{user_id}", { params: { path: { user_id } } })),
  createReport: (subject_id: string, reason: string) =>
    unwrap(http.POST("/reports", { body: { subject_id, reason } })),

  // --- relationship journal (PRD v1.3 slice 1). Note text travels in bodies only, never in a URL ---
  getJournal: (connection_id: string) =>
    unwrap(http.GET("/connections/{connection_id}/journal", { params: { path: { connection_id } } })),
  addNote: (connection_id: string, text: string) =>
    unwrap(http.POST("/connections/{connection_id}/notes", { params: { path: { connection_id } }, body: { text } })),
  editNote: (connection_id: string, note_id: string, text: string) =>
    unwrap(
      http.PUT("/connections/{connection_id}/notes/{note_id}", { params: { path: { connection_id, note_id } }, body: { text } }),
    ),
  deleteNote: (connection_id: string, note_id: string) =>
    unwrap(http.DELETE("/connections/{connection_id}/notes/{note_id}", { params: { path: { connection_id, note_id } } })),
  addItem: (connection_id: string, text: string) =>
    unwrap(http.POST("/connections/{connection_id}/items", { params: { path: { connection_id } }, body: { text } })),
  editItem: (connection_id: string, item_id: string, body: S["JournalItemUpdate"]) =>
    unwrap(http.PUT("/connections/{connection_id}/items/{item_id}", { params: { path: { connection_id, item_id } }, body })),
  deleteItem: (connection_id: string, item_id: string) =>
    unwrap(http.DELETE("/connections/{connection_id}/items/{item_id}", { params: { path: { connection_id, item_id } } })),
  getPrepCard: (connection_id: string) =>
    unwrap(http.GET("/connections/{connection_id}/prep", { params: { path: { connection_id } } })),
  listPastConnections: () => unwrap(http.GET("/journal/past")),
  deletePastConnection: (connection_id: string) =>
    unwrap(http.DELETE("/journal/past/{connection_id}", { params: { path: { connection_id } } })),
  getReflection: () => unwrap(http.GET("/journal/reflection")),
  /** The answer is an attachment in either format, so it is read as a file with the server's name. */
  exportJournal: async (format: S["JournalExport"]["format"]) => {
    let filename = `my-journal.${format}`;
    const call = http.POST("/journal/export", { body: { format, confirm: true }, parseAs: "blob" }).then((r) => {
      filename = /filename="([^"]+)"/.exec(r.response.headers.get("content-disposition") ?? "")?.[1] ?? filename;
      return r;
    });
    // The schema types the JSON body; `parseAs: "blob"` is what is returned for both formats.
    return { blob: (await unwrap(call)) as unknown as Blob, filename };
  },

  // --- circles ---
  listCircles: (query: CirclesQuery = {}) => unwrap(http.GET("/circles", { params: { query } })),
  createCircle: (body: S["CircleCreate"]) => unwrap(http.POST("/circles", { body })),
  getCircle: (circle_id: string) =>
    unwrap(http.GET("/circles/{circle_id}", { params: { path: { circle_id } } })),
  updateCircle: (circle_id: string, body: S["CircleUpdate"]) =>
    unwrap(http.PATCH("/circles/{circle_id}", { params: { path: { circle_id } }, body })),
  joinCircle: (circle_id: string) =>
    unwrap(http.POST("/circles/{circle_id}/join", { params: { path: { circle_id } } })),
  leaveCircle: (circle_id: string) =>
    unwrap(http.DELETE("/circles/{circle_id}/membership", { params: { path: { circle_id } } })),
  listApplications: (circle_id: string) =>
    unwrap(http.GET("/circles/{circle_id}/applications", { params: { path: { circle_id } } })),
  approveApplication: (circle_id: string, user_id: string) =>
    unwrap(
      http.POST("/circles/{circle_id}/applications/{user_id}/approve", {
        params: { path: { circle_id, user_id } },
      }),
    ),
  declineApplication: (circle_id: string, user_id: string) =>
    unwrap(
      http.POST("/circles/{circle_id}/applications/{user_id}/decline", {
        params: { path: { circle_id, user_id } },
      }),
    ),
  getMemberMatchingFields: (circle_id: string, user_id: string) =>
    unwrap(
      http.GET("/circles/{circle_id}/members/{user_id}/matching-fields", {
        params: { path: { circle_id, user_id } },
      }),
    ),

  // --- events ---
  listEvents: (when: "upcoming" | "past" | "all" = "all") =>
    unwrap(http.GET("/events", { params: { query: { when } } })),
  listMyEvents: () => unwrap(http.GET("/events/mine")),
  getEvent: (event_id: string) =>
    unwrap(http.GET("/events/{event_id}", { params: { path: { event_id } } })),
  createEvent: (body: S["EventWrite"]) => unwrap(http.POST("/events", { body })),
  updateEvent: (event_id: string, body: S["EventWrite"]) =>
    unwrap(http.PUT("/events/{event_id}", { params: { path: { event_id } }, body })),
  submitEvent: (event_id: string) =>
    unwrap(http.POST("/events/{event_id}/submit", { params: { path: { event_id } } })),
  withdrawEvent: (event_id: string) =>
    unwrap(http.POST("/events/{event_id}/withdraw", { params: { path: { event_id } } })),
  cancelEvent: (event_id: string) =>
    unwrap(http.POST("/events/{event_id}/cancel", { params: { path: { event_id } } })),
  addCoHost: (event_id: string, user_id: string) =>
    unwrap(http.PUT("/events/{event_id}/co-hosts/{user_id}", { params: { path: { event_id, user_id } } })),
  removeCoHost: (event_id: string, user_id: string) =>
    unwrap(
      http.DELETE("/events/{event_id}/co-hosts/{user_id}", { params: { path: { event_id, user_id } } }),
    ),
  register: (event_id: string) =>
    unwrap(http.POST("/events/{event_id}/registrations", { params: { path: { event_id } } })),
  unregister: (event_id: string) =>
    unwrap(http.DELETE("/events/{event_id}/registrations/me", { params: { path: { event_id } } })),
  getAttendance: (event_id: string) =>
    unwrap(http.GET("/events/{event_id}/attendance", { params: { path: { event_id } } })),
  markAttendance: (event_id: string, user_id: string, attended: boolean) =>
    unwrap(
      http.PUT("/events/{event_id}/attendance", {
        params: { path: { event_id } },
        body: { user_id, attended },
      }),
    ),
  claimAttendance: (event_id: string) =>
    unwrap(http.POST("/events/{event_id}/attendance-claims", { params: { path: { event_id } } })),
  withdrawClaim: (event_id: string) =>
    unwrap(http.DELETE("/events/{event_id}/attendance-claims/me", { params: { path: { event_id } } })),
  approveClaim: (event_id: string, claim_id: string) =>
    unwrap(
      http.POST("/events/{event_id}/attendance-claims/{claim_id}/approve", {
        params: { path: { event_id, claim_id } },
      }),
    ),
  declineClaim: (event_id: string, claim_id: string) =>
    unwrap(
      http.POST("/events/{event_id}/attendance-claims/{claim_id}/decline", {
        params: { path: { event_id, claim_id } },
      }),
    ),
  checkin: (event_id: string, code: string) =>
    unwrap(http.POST("/events/{event_id}/checkin", { params: { path: { event_id } }, body: { code } })),
  rotateCheckinCode: (event_id: string) =>
    unwrap(http.PUT("/events/{event_id}/checkin-code", { params: { path: { event_id } } })),
  disableCheckinCode: (event_id: string) =>
    unwrap(http.DELETE("/events/{event_id}/checkin-code", { params: { path: { event_id } } })),
  getReconnectList: (event_id: string) =>
    unwrap(http.GET("/events/{event_id}/reconnect", { params: { path: { event_id } } })),
  putReconnectConsent: (event_id: string, opted_in: boolean) =>
    unwrap(
      http.PUT("/events/{event_id}/reconnect-consent", {
        params: { path: { event_id } },
        body: { opted_in },
      }),
    ),
  listVenues: () => unwrap(http.GET("/venues")),

  // --- admin ---
  eventQueue: () => unwrap(http.GET("/admin/events/queue")),
  decideEvent: (event_id: string, body: S["EventDecisionRequest"]) =>
    unwrap(http.POST("/admin/events/{event_id}/decision", { params: { path: { event_id } }, body })),
  listReports: () => unwrap(http.GET("/admin/reports")),
  createVenue: (body: S["VenueWrite"]) => unwrap(http.POST("/admin/venues", { body })),
  updateVenue: (venue_id: string, body: S["VenueWrite"]) =>
    unwrap(http.PUT("/admin/venues/{venue_id}", { params: { path: { venue_id } }, body })),
  deleteVenue: (venue_id: string) =>
    unwrap(http.DELETE("/admin/venues/{venue_id}", { params: { path: { venue_id } } })),
  listUsers: () => unwrap(http.GET("/admin/users")),
  putRoles: (user_id: string, organiser: boolean) =>
    unwrap(http.PUT("/admin/users/{user_id}/roles", { params: { path: { user_id } }, body: { organiser } })),
  getUserMatchingFields: (user_id: string) =>
    unwrap(http.GET("/admin/users/{user_id}/matching-fields", { params: { path: { user_id } } })),
  accessLog: () => unwrap(http.GET("/admin/access-log")),
  metrics: () => unwrap(http.GET("/admin/metrics")),
};
