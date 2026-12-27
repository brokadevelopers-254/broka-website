import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";

// Every Android download goes through this route on broka.co.ke. CI builds the
// APK from the app repository's main branch and publishes it as the asset of
// the "latest-release" release; the release account and repository are never
// exposed to visitors: the URL stays on our own domain and the file is streamed
// from that release on the server.
//
// The owner, repository and asset name below must match what
// broka/.github/workflows/build.yml publishes (`latest-release` with
// `app-arm64-v8a-release.apk`). If the release cannot be reached - or does not
// return an APK - the copy bundled in public/downloads is served instead, so
// the button never dead-ends. Keep that bundled copy refreshed from the latest
// release whenever the app changes.
const RELEASE_URL =
  process.env.BROKA_APP_RELEASE_URL ??
  "https://github.com/brokadevelopers-254/broka/releases/latest/download/app-arm64-v8a-release.apk";
const LOCAL_APK = path.join(process.cwd(), "public", "downloads", "app-arm64-v8a-release.apk");

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const APK_HEADERS: Record<string, string> = {
  "Content-Type": "application/vnd.android.package-archive",
  "Content-Disposition": 'attachment; filename="broka-android.apk"',
  "Cache-Control": "public, max-age=300, s-maxage=300",
  "X-Content-Type-Options": "nosniff",
};

function fromLocalFile(size: number): Response {
  const stream = Readable.toWeb(fs.createReadStream(LOCAL_APK)) as unknown as ReadableStream<Uint8Array>;
  return new Response(stream, {
    status: 200,
    headers: { ...APK_HEADERS, "Content-Length": String(size) },
  });
}

/**
 * An APK is a ZIP archive, so it starts with "PK\x03\x04" (or the empty-archive
 * marker "PK\x05\x06"). Anything else - an HTML error page, a redirect notice -
 * is not a build we can hand to a phone. Reads the first chunk and hands back a
 * stream that replays it before the rest of the response.
 */
async function asApkStream(body: ReadableStream<Uint8Array>): Promise<ReadableStream<Uint8Array> | null> {
  const reader = body.getReader();
  const first = await reader.read();
  const chunk = first.value;
  const isZip =
    !first.done &&
    !!chunk &&
    chunk.length >= 4 &&
    chunk[0] === 0x50 &&
    chunk[1] === 0x4b &&
    ((chunk[2] === 0x03 && chunk[3] === 0x04) || (chunk[2] === 0x05 && chunk[3] === 0x06));
  if (!isZip) {
    // Release the upstream body without waiting for it: on some runtimes
    // cancelling a response stream can take a moment, and the visitor is
    // waiting on the bundled copy instead.
    void reader.cancel().catch(() => {});
    return null;
  }
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(chunk);
    },
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) controller.close();
      else controller.enqueue(value);
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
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
      const apk = await asApkStream(upstream.body);
      if (apk) {
        const headers: Record<string, string> = { ...APK_HEADERS };
        const length = upstream.headers.get("content-length");
        if (length) headers["Content-Length"] = length;
        return new Response(apk, { status: 200, headers });
      }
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
