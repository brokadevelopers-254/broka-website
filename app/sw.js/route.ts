import { SERVICE_WORKER_SOURCE } from "@/lib/service-worker";

export const dynamic = "force-static";

/** The service worker itself: plain JavaScript at /sw.js, with the scope
 *  "/" the browser needs for it to answer pushes for every page on the site
 *  (including the storefront paths passed on to /store/*). No caching, so it
 *  can be replaced at any time. */
export function GET() {
  return new Response(SERVICE_WORKER_SOURCE, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
      "Service-Worker-Allowed": "/",
    },
  });
}
