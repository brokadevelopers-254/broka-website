// The browser's calls to this site's own /api/messaging routes: the inbox,
// the updates feed, notification choices and browser push, and the store
// owner's conversations. Mirrors the storefront's web-api.ts: every call that
// changes something carries X-Broka-Web (checked by the server's CSRF guard)
// and every failure comes back as one shape, so a page shows a sentence and
// never a stack trace or a lost form.

export interface MessagingError {
  code: string;
  message: string;
  [key: string]: unknown;
}

export type MessagingResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; error: MessagingError };

const OFFLINE: MessagingError = {
  code: "NETWORK",
  message: "Couldn't reach BROKA - check your connection. Nothing was lost; try again.",
};

export async function messagingFetch<T = unknown>(
  path: string,
  init: { method?: "GET" | "POST" | "DELETE"; body?: unknown } = {},
): Promise<MessagingResult<T>> {
  const method = init.method ?? "GET";
  const headers: Record<string, string> = { Accept: "application/json" };
  if (method !== "GET") headers["X-Broka-Web"] = "1";
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(`/api/messaging/${path}`, {
      method,
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    return { ok: false, status: 0, error: OFFLINE };
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (res.ok) return { ok: true, status: res.status, data: data as T };
  const error = (data as { error?: MessagingError } | null)?.error;
  return {
    ok: false,
    status: res.status,
    error:
      error && typeof error.message === "string"
        ? error
        : { code: `HTTP_${res.status}`, message: "BROKA could not do that just now. Try again." },
  };
}

/** A fresh key for one attempt at one message (client_msg_id). */
export function newMessagingKey(): string {
  try {
    return crypto.randomUUID().replace(/-/g, "");
  } catch {
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}`.replace(/[^A-Za-z0-9_-]/g, "");
  }
}

/** The session ended while this page was open: tell the shared session hook,
 *  so every signed-in surface on the page returns to its sign-in state. */
export function notifySessionLost(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("broka:session-changed", { detail: { user: null } }));
  }
}
