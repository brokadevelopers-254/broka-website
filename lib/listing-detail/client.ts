export class ListingApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = "ListingApiError";
  }
}

export async function listingFetch<T = unknown>(
  path: string,
  init: { method?: string; body?: unknown; form?: FormData; timeoutMs?: number } = {},
): Promise<T> {
  const method = init.method ?? "GET";
  const headers: Record<string, string> = { Accept: "application/json" };
  if (method !== "GET") {
    // A multipart upload sets its own boundary; never JSON-stringify it.
    if (!init.form) headers["Content-Type"] = "application/json";
    headers["X-Broka-Web"] = "1";
  }
  let res: Response;
  try {
    res = await fetch(`/api/listing/${path}`, {
      method,
      headers,
      body: init.form ?? (init.body !== undefined ? JSON.stringify(init.body) : undefined),
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.timeout(init.timeoutMs ?? 30_000),
    });
  } catch (err) {
    if ((err as Error).name === "TimeoutError") {
      throw new ListingApiError(0, "That took too long. Check your connection and try again.");
    }
    throw new ListingApiError(0, "Couldn't reach BROKA. Check your connection and try again.");
  }

  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!res.ok) {
    const obj = (data ?? {}) as Record<string, unknown>;
    const errObj = (obj.error ?? {}) as Record<string, unknown>;
    const detail = obj.detail;
    let message = "Something went wrong. Please try again.";
    if (typeof errObj.message === "string" && errObj.message.trim()) message = errObj.message;
    else if (typeof detail === "string" && detail.trim()) message = detail;
    else if (detail && typeof detail === "object" && typeof (detail as Record<string, unknown>).message === "string") {
      message = (detail as Record<string, unknown>).message as string;
    } else if (typeof obj.message === "string") message = obj.message;
    throw new ListingApiError(
      res.status,
      message,
      typeof errObj.code === "string" ? errObj.code : undefined,
    );
  }
  return data as T;
}
