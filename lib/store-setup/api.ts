// Browser-side client for /api/store proxy endpoints. Never touches tokens.

export class StoreApiError extends Error {
  status: number;
  code: string;
  errorCode: string | null;

  constructor(message: string, status: number, code = `HTTP_${status}`, errorCode: string | null = null) {
    super(message);
    this.name = "StoreApiError";
    this.status = status;
    this.code = code;
    this.errorCode = errorCode;
  }
}

export interface StoreFetchOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown | FormData;
  idempotencyKey?: string;
}

export async function storeFetch<T = unknown>(path: string, options: StoreFetchOptions = {}): Promise<T> {
  const cleanPath = path.replace(/^\/+/, "");
  const headers: Record<string, string> = { "X-Broka-Web": "1", Accept: "application/json" };
  const isForm = typeof FormData !== "undefined" && options.body instanceof FormData;

  let body: BodyInit | undefined;
  if (options.body !== undefined) {
    if (isForm) body = options.body as FormData;
    else {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(options.body);
    }
  }
  if (options.idempotencyKey) headers["X-Idempotency-Key"] = options.idempotencyKey;

  let res: Response;
  try {
    res = await fetch(`/api/store/${cleanPath}`, {
      method: options.method ?? "GET",
      headers,
      body,
      cache: "no-store",
      credentials: "same-origin",
    });
  } catch {
    throw new StoreApiError("Couldn't reach BROKA. Check your connection and try again.", 503, "NETWORK");
  }

  const text = await res.text();
  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    parsed = null;
  }

  if (!res.ok) {
    const errObj = (parsed?.error && typeof parsed.error === "object" ? parsed.error : {}) as Record<string, unknown>;
    const code = typeof errObj.code === "string" ? errObj.code : `HTTP_${res.status}`;
    const message =
      (typeof errObj.message === "string" && errObj.message) ||
      (res.status === 413 ? "Images must be 10 MB or smaller." : null) ||
      (res.status >= 500 ? "BROKA is having trouble reaching its servers right now. Please try again shortly." : null) ||
      "BROKA could not do that just now. Try again.";
    throw new StoreApiError(message, res.status, code, res.headers.get("x-error-code"));
  }

  return (parsed ?? {}) as T;
}

export function friendlyStoreError(err: unknown, fallback: string): string {
  if (err instanceof StoreApiError && err.message) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return `st-${crypto.randomUUID()}`;
  return `st-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;
}
