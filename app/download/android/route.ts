import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";

// Every Android download goes through this route on broka.co.ke. The build is
// published as a release asset, but the release account and repository are
// never exposed to visitors: the URL stays on our own domain and the file is
// streamed from the release on the server. If the release cannot be reached
// (or BROKA_APP_RELEASE_URL is not configured yet), the copy bundled in
// public/downloads is served instead, so the button never dead-ends.
const RELEASE_URL =
  process.env.BROKA_APP_RELEASE_URL ??
  "https://github.com/Xxavier-ml/broka/releases/latest/download/broka-release.apk";
const LOCAL_APK = path.join(process.cwd(), "public", "downloads", "app-arm64-v8a-release.apk");

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const APK_HEADERS: Record<string, string> = {
  "Content-Type": "application/vnd.android.package-archive",
  "Content-Disposition": 'attachment; filename="broka-android.apk"',
  "Cache-Control": "public, max-age=300, s-maxage=600",
  "X-Content-Type-Options": "nosniff",
};

function fromLocalFile(size: number): Response {
  const stream = Readable.toWeb(fs.createReadStream(LOCAL_APK)) as unknown as ReadableStream<Uint8Array>;
  return new Response(stream, {
    status: 200,
    headers: { ...APK_HEADERS, "Content-Length": String(size) },
  });
}

export async function GET() {
  try {
    const upstream = await fetch(RELEASE_URL, {
      redirect: "follow",
      cache: "no-store",
      headers: { "User-Agent": "broka-website" },
    });
    if (upstream.ok && upstream.body) {
      const headers: Record<string, string> = { ...APK_HEADERS };
      const length = upstream.headers.get("content-length");
      if (length) headers["Content-Length"] = length;
      return new Response(upstream.body, { status: 200, headers });
    }
  } catch {
    // Fall through to the bundled build.
  }

  try {
    const stat = await fs.promises.stat(LOCAL_APK);
    if (stat.isFile() && stat.size > 0) return fromLocalFile(stat.size);
  } catch {
    // No bundled build either.
  }

  return new Response(
    "The BROKA app download is temporarily unavailable. Please try again in a few minutes.",
    {
      status: 503,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Retry-After": "300",
        "Cache-Control": "no-store",
      },
    },
  );
}
