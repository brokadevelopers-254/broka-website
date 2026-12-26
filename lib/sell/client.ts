// Browser-side client for /api/sell proxy endpoints. Never touches tokens.

export class SellApiError extends Error {
  status: number;
  code: string;
  errorCode: string | null;
  upgradeTo: string | null;

  constructor(message: string, status: number, code: string, errorCode: string | null = null, upgradeTo: string | null = null) {
    super(message);
    this.name = "SellApiError";
    this.status = status;
    this.code = code;
    this.errorCode = errorCode;
    this.upgradeTo = upgradeTo;
  }
}

export interface SellFetchOptions {
  method?: "GET" | "POST";
  body?: unknown | FormData;
  idempotencyKey?: string;
}

export async function sellFetch<T = unknown>(path: string, options: SellFetchOptions = {}): Promise<T> {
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
    res = await fetch(`/api/sell/${cleanPath}`, {
      method: options.method ?? "GET",
      headers,
      body,
      cache: "no-store",
      credentials: "same-origin",
    });
  } catch {
    throw new SellApiError("Couldn't reach BROKA. Check your connection and try again.", 503, "NETWORK");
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
    const headerCode = res.headers.get("x-error-code");
    const upgradeTo = typeof errObj.upgrade_to === "string" ? errObj.upgrade_to : null;
    throw new SellApiError(message, res.status, code, headerCode, upgradeTo);
  }

  return (parsed ?? {}) as T;
}

export function isImageGoneError(err: unknown): boolean {
  if (!(err instanceof SellApiError)) return false;
  return err.errorCode === "IMAGE_GONE" || err.code === "IMAGE_GONE" || err.message.includes("An image wasn't found");
}

export function friendlyErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof SellApiError) return err.message || fallback;
  return fallback;
}
