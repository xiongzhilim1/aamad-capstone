import createClient from "openapi-fetch";
import type { paths } from "./schema";
import type { S } from "./types";

/**
 * Transport for every backend call.
 *
 * The browser only ever calls relative `/api/*` paths; the rewrite in next.config.ts strips
 * `/api` and proxies to the backend. Auth is the server-set HttpOnly `pc_session` cookie, so
 * nothing here reads, stores or sends a token.
 *
 * Until @integration.eng wires the backend, requests are answered in the browser by
 * `lib/api/mock`. Set NEXT_PUBLIC_API_MODE=live to send them to `/api/*` instead.
 */
export const API_MODE: "mock" | "live" = process.env.NEXT_PUBLIC_API_MODE === "live" ? "live" : "mock";

export const http = createClient<paths>({
  baseUrl: "/api",
  credentials: "same-origin",
  fetch:
    process.env.NEXT_PUBLIC_API_MODE === "live"
      ? undefined
      : async (request) => (await import("./mock/fetch")).mockFetch(request),
});

/** The one error shape the UI handles: the backend envelope, flattened. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fallback: S["ErrorBody"]["fallback"];
  readonly traceId: string;
  readonly fields: S["FieldError"][];
  readonly retryAt: string | null;

  constructor(status: number, body: Partial<S["ErrorBody"]>) {
    super(body.message ?? "Something went wrong. Nothing was lost.");
    this.name = "ApiError";
    this.status = status;
    this.code = body.code ?? "unknown";
    this.fallback = body.fallback ?? null;
    this.traceId = body.trace_id ?? "";
    this.fields = body.fields ?? [];
    this.retryAt = body.retry_at ?? null;
  }

  get notFound() {
    return this.status === 404;
  }
  fieldMessage(field: string): string | undefined {
    return this.fields.find((f) => f.field === field || f.field.endsWith(`.${field}`))?.message;
  }
}

export function isAbort(e: unknown): boolean {
  return e instanceof DOMException && e.name === "AbortError";
}

export function toApiError(e: unknown): ApiError {
  if (e instanceof ApiError) return e;
  return new ApiError(0, {
    code: "network",
    message: "We couldn't reach the server. Check your connection and try again.",
  });
}

type Result<T> = { data?: T; error?: unknown; response: Response };

/** Resolve with the 2xx body, or throw an ApiError built from the error envelope. */
export async function unwrap<T>(call: Promise<Result<T>>): Promise<T> {
  let result: Result<T>;
  try {
    result = await call;
  } catch (e) {
    if (isAbort(e)) throw e;
    throw toApiError(e);
  }
  if (!result.response.ok) {
    const envelope = result.error as Partial<S["ErrorEnvelope"]> | undefined;
    throw new ApiError(result.response.status, envelope?.error ?? {});
  }
  return result.data as T;
}
