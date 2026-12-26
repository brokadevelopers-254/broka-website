import { apiBaseUrl, sessionUserFromMe } from "./session";

/** Server-side helper for reading the signed-in user from the access cookie. */
export async function readSessionUserFromAccessToken(accessToken: string | undefined) {
  if (!accessToken) return null;
  try {
    const res = await fetch(`${apiBaseUrl()}/auth/me`, {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    return sessionUserFromMe(await res.json());
  } catch {
    return null;
  }
}
