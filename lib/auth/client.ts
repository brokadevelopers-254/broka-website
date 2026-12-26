// Browser-side helper for talking to this website's /api/auth/* routes.
// Tokens stay in httpOnly cookies on the server; the X-Broka-Web header is
// required by the server's CSRF guard on every non-GET request.

export class AuthApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
    this.name = "AuthApiError";
  }
}

export async function authFetch<T = Record<string, unknown>>(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const method = options.method ?? "GET";
  let res: Response;
  try {
    res = await fetch(`/api/auth${path}`, {
      method,
      headers: {
        Accept: "application/json",
        ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
        "X-Broka-Web": "1",
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    throw new AuthApiError(
      "Couldn't reach BROKA. Check your connection and try again.",
      0,
      "NETWORK_ERROR",
    );
  }

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const err = (data as { error?: { message?: string; code?: string } } | null)?.error;
    const detail = (data as { detail?: unknown } | null)?.detail;
    const fallbackMsg =
      typeof detail === "string"
        ? detail
        : res.status === 429
          ? "Too many attempts. Please wait a little while and try again."
          : "Something went wrong. Please try again.";
    throw new AuthApiError(
      err?.message ?? fallbackMsg,
      res.status,
      err?.code ?? `HTTP_${res.status}`,
    );
  }

  // Persistent navigation/footer must update immediately after authentication,
  // including when the account page stays mounted after registration/logout.
  if (typeof window !== "undefined" && (["/login", "/register", "/logout"].includes(path) || (path === "/session" && method === "DELETE"))) {
    const user = path === "/logout" || (path === "/session" && method === "DELETE") ? null : (data as { user?: unknown } | null)?.user;
    window.dispatchEvent(new CustomEvent("broka:session-changed", { detail: { user: user ?? null } }));
  }
  return data as T;
}
