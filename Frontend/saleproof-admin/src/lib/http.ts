// Pure helpers for src/lib/api.ts. No browser or "@/" imports, so they can be unit tested with `node --test`.

export class ApiError extends Error {
  status: number;
  // The server's own words for a 400, when it sent any. Forms may show it; generic screens should not.
  detail?: string;
  constructor(status: number, message: string, detail?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

// The backend sends { error: "..." } (Nest's ErrorFilter). Older shapes { message } are read too.
// Only 400 (a form problem) and 409 (a rule such as "last Owner") carry text meant for people.
export function detailFrom(status: number, text: string): string | undefined {
  if ((status !== 400 && status !== 409) || !text) return undefined;
  try {
    const body = JSON.parse(text) as { error?: unknown; message?: unknown };
    const m = typeof body.error === "string" ? body.error : body.message;
    const out = Array.isArray(m) ? m.filter((x) => typeof x === "string").join(" ") : m;
    return typeof out === "string" && out.length > 0 && out.length <= 200 ? out : undefined;
  } catch {
    return undefined;
  }
}

// Plain-language text for each kind of failure. The technical detail goes to the console only.
// status 0 = timed out, -1 = the request never reached the server (offline, blocked, wrong URL).
export function friendlyMessage(status: number): string {
  if (status === 0) return "The server did not answer in time. Check your connection and try again.";
  if (status === -1) return "Could not reach the server. Check your connection and try again.";
  if (status === 401) return "Your session ended. Please sign in again.";
  if (status === 403) return "Your account does not have permission to do this.";
  if (status === 404) return "We could not find what you asked for.";
  if (status === 409) return "This conflicts with something that already exists.";
  if (status === 413) return "That file or request is too large.";
  if (status === 429) return "Too many requests. Please wait a moment and try again.";
  if (status >= 500) return "Something went wrong on our side. Please try again in a moment.";
  return "The request could not be completed. Check the details and try again.";
}

// 4xx errors will not fix themselves, so they are not retried (and 0/-1 network errors are).
export function isClientError(err: unknown): boolean {
  return err instanceof ApiError && err.status >= 400 && err.status < 500;
}

export function isNetworkError(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 0 || err.status === -1);
}

// Best-effort JSON parse. An empty body is fine (204), a broken body is an error from the server side.
export function parseBody<T>(text: string): T {
  if (!text) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ApiError(502, friendlyMessage(502));
  }
}

// Joins the caller's signal (TanStack Query passes one) with our own timeout signal.
export function joinSignals(a: AbortSignal | null | undefined, b: AbortSignal): AbortSignal {
  if (!a) return b;
  const anyFn = (AbortSignal as unknown as { any?: (s: AbortSignal[]) => AbortSignal }).any;
  if (anyFn) return anyFn([a, b]);
  const ctrl = new AbortController();
  const stop = () => ctrl.abort();
  if (a.aborted || b.aborted) ctrl.abort();
  a.addEventListener("abort", stop, { once: true });
  b.addEventListener("abort", stop, { once: true });
  return ctrl.signal;
}

// The sign-in cookie is sent by the browser on every request. A request that changes something must also carry this
// header (the backend checks it), so another site cannot make the browser change data. Plain reads do not need it.
export function csrfHeader(method?: string): Record<string, string> {
  const m = (method ?? "GET").toUpperCase();
  return m === "GET" || m === "HEAD" || m === "OPTIONS" ? {} : { "x-sp-csrf": "1" };
}

// Paths where a 401 means "wrong details", not "your session ended".
const AUTH_PATHS = ["/auth/login", "/auth/reset-password", "/auth/forgot-password"];
export function isAuthPath(path: string): boolean {
  return AUTH_PATHS.some((p) => path === p || path.startsWith(p + "?"));
}
