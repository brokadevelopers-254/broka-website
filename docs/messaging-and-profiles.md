# Direct messaging and standalone user profiles

This document covers two buyer-facing flows added after the `ProductScreen` port:

1. **Web-storefront-style direct messaging** opened by **Start Negotiation** / **Contact Seller** on `/listings/[id]` (modal sheet and `/negotiate` full-page route).
2. **Standalone user profile page** at `/users/[id]` (with `/user-profile` compatibility alias).

Reference sources in `brokadevelopers-254/broka`:
- Web storefront: `web/src/components/EnquiryThread.tsx`, `MessageComposer.tsx`, `MessageHistory.tsx`, `lib/messages.ts`, `lib/thread-shape.ts`.
- Flutter app: `flutter_app/lib/screens/user_profile_screen.dart`, review screens/models, and backend `api/domains/auth/router.py` (`/auth/user/{id}`), `api/domains/reviews` (`/reviews/*`), and negotiation routes.

The Zeno broker negotiation chat (`POST /negotiate/message`) is **not** used by these screens and is not exposed through the web proxies.

---

## 1. Direct messaging

### Routes & UI components

| Route / entry | Description |
| --- | --- |
| `/listings/[id]?chat=1` or **Start Negotiation** / **Contact Seller** | Opens `NegotiationSheet` → `ModalShell` containing `MessagingThread` with product context bar (thumb/emoji, name, price, link back to listing). Full-screen (`100dvh`) sheet on phones; centered 720px card on viewports ≥ 640px. |
| `/negotiate?listing=<id>` (also accepts `listing_id` / `id`) | Standalone chat page (`noindex`, viewport `interactiveWidget: 'resizes-content'`). Signed-in buyer chats with seller; seller replying to a specific buyer uses `?buyer_id=<buyerId>` (`me = "seller"`, `storeId = null`). |
| `/negotiate` without a listing id | Shows a browse-marketplace prompt card. Invalid or unknown listing id returns 404 via `notFound()`. |

Components live in `components/messaging/`:
- `MessagingThread.tsx` — thread state, polling, optimistic delivery, read watermarks, presence, drafts.
- `MessageHistory.tsx` — Kenya-time day headings (`Today`, `Yesterday`, `Mon 16 Nov`, `16 Nov 2025`), 5-minute same-side turn grouping, single/double check receipts, failure actions.
- `MessageComposer.tsx` — auto-growing textarea (`maxLength` 2000, counter within last 200 chars), Enter-to-send only when `(hover: hover) and (pointer: fine)` (Shift+Enter for newline), disabled Send until ≥ 2 trimmed characters, safety notice.
- `NegotiatePageClient.tsx` — session-aware wrapper for `/negotiate` (loading state, sign-in gate linking `/account?next=...`, owner note when no `buyer_id`).

### Sending endpoints by listing type

- **Store product** (`listing.store_id` present and viewer is buyer): sends through the exact web storefront endpoint `POST /stores/{storeId}/enquiries` with `{ content, listing_id, client_msg_id }`. Upstream returns `201` `{ ok, message }` and runs `negotiate.direct_message` (no AI reply).
- **Personal (non-store) listing, or seller replying in their own thread**: sends `POST /negotiate/direct-message` with `{ listing_id, sender_role, sender_id, content, client_msg_id }` plus `buyer_id` when replying as seller. The proxy enforces `content` of **2–2000 Unicode code points** and forwards to upstream `POST /negotiate/direct-message`.

### History filtering (server-side first)

`GET /api/listing/negotiate/{listingId}/history` shapes upstream rows **on the Next.js server** via `threadFromDirect` before serializing to browser JavaScript:
- Keeps only `role` in `buyer | seller` with `via_ai !== true`.
- Drops `deleted` and `call` message types (and `deleted: true` rows).
- Strips `media_url` and all media URLs; non-text/non-`order_request` kinds render as fixed mentions only (`📷 A photo - open the BROKA app to see it.` / `🎙️ A voice note or file - open the BROKA app.`).
- Keeps `client_msg_id` only on rows matching the viewer's own side (`me` check on client; server strips invalid client ids).
- Client calls `threadFromDirect(hist, me)` again as a defensive guard; it accepts both `msg_type` (raw API) and `kind` (already shaped) so double-shaping is idempotent.

### Read receipts & presence

- Seen state (`✓✓ Seen` cyan double check) is computed **only** from explicit API data: a message's own `read_at` / `is_read`, or the counterpart's `last_read` watermark from `GET /negotiate/{listingId}/read-status` (`seller_last_read` for buyers, `buyer_last_read` for sellers) at or after the message's `created_at`. Pending local bubbles never show Seen.
- Read marking posts only `{ up_to_message_id }` (plus `buyer_id` for seller mode) to `POST /negotiate/{listingId}/mark-read` — **never** a client timestamp or "mark all now". Only the newest visible counterpart message id is sent, deduplicated client-side.
- Backend naive timestamps without timezone suffix are parsed as UTC (`parseBackendDate`), and all day/clock labels render in `Africa/Nairobi` on a 24-hour clock.
- Presence refreshes every 30s via `GET /api/listing/auth/user/{sellerId}/presence` (auth-required upstream); header identity links to `/users/{sellerId}`.

### Optimistic send, retries, drafts & polling

- **Optimistic bubbles**: `Sending…` → `Sent` → `Seen`. `client_msg_id` (32-hex UUID without hyphens) is generated per message, reused on Retry, and reconciled against history rows so a message never duplicates.
- **Retryable failures** (network/timeout `0`, `429` rate limit, `5xx`): bubble stays visible with friendly copy (no raw limiter numbers) and **Retry** (same `client_msg_id`) plus **Edit**.
- **Non-retryable 4xx** (e.g. `STORE_NOT_OPEN` 409, own-store 400, length validation): **Edit** puts the text back into the composer (appending to existing draft text if non-empty) and removes the failed bubble; no Retry button.
- **`401` during send or read**: pending bubble is removed and text restored into the composer draft, then `onRequireAuth` runs (opens the listing's auth-prompt sheet, or redirects `/negotiate` to `/account?next=...`).
- **Drafts**: stored per `userId:me:listingId:buyerId` in `sessionStorage` (`broka_direct_draft:...`), restored on reopen, cleared when emptied.
- **Sync cadence**: 20s polling while tab is visible, immediate refresh on `visibilitychange` if last read was > 5s ago, manual refresh button, scroll stickiness near bottom and a `New messages` pill when scrolled up.

---

## 2. Standalone user profile (`/users/[id]`)

| Route | Behavior |
| --- | --- |
| `/users/[id]` | Canonical profile page (`force-dynamic`, `noindex`, 404 on malformed id). Wrapped in `.ld-page.up-page` below fixed site header. |
| `/user-profile?user_id=<id>` | Compatibility alias (also accepts `id` or `userId` query param) → `redirect('/users/<id>')`; missing/invalid id returns 404. |

Entry points:
- Listing detail seller main button (`data-testid="seller-profile-link"`, aria-label `View seller ...`) navigates to `/users/{seller_id}`.
- Chat sheet header identity (`data-testid="chat-seller-link"`) links to `/users/{sellerId}`.

### Data sources & guest gating

- **Server-rendered public data** (fetched in parallel on the server without cookies): `GET /listings/?seller_id=<id>&limit=40&lean=true`, `GET /reviews/summary/<id>`, `GET /reviews/seller/<id>?limit=10&offset=0`.
- **Auth-required upstream profile** (`GET /auth/user/{id}`): fetched client-side through `/api/profile/users/{id}` only after session confirmation (`useSessionUser` via `/api/auth/session`, which also rotates expired access cookies). Phone number, presence label, business location/distance from full profile, and initials/profile photo depend on this call, matching Flutter's auth-gated profile endpoint. Guests see public reviews, standing from listing/listings data, listings grid, and a **Sign in** banner (`/account?next=/users/<id>`), and **zero** upstream `/auth/user/*` or `/reviews/my-deals` requests are made.

### Display & business rules (ported from `UserProfileScreen`)

- Display name = `nickname` → `name` → `"BROKA user"`. Official name shown when `name` differs from display name; business name from `business_display_name` / `business_name` when different.
- Initials from first letters of first two words; verified badge when `is_verified`; presence shows `"Online now"` or `last_seen_label` (refreshed every 30s via presence endpoint).
- Geolocation is only read if permission is **already granted** (never prompts unprompted); when supplied as `lat`/`lng`, upstream computes `distance_km` (`~X.X km away`).
- Phone row: `tel:` dial link (`dialablePhone`) + formatted display (`formatPhoneDisplay`) + copy button (`Number copied` snackbar).
- Seller detection: `account_type === 'buyer_seller'` or `completedDeals > 0` or `seller_standing != null` or `listings.length > 0`.
- Track record shows **3** facts: **Deals done**, **Listings** (`40+` at the 40-item cap), **Disputed** (`%` or `—`). **Escrow success is intentionally hidden** while `PAYMENTS_SHOWN = false` in the app. Standing tiles reuse the listing's `SellerStandingTiles`.
- Listings CTA: 1 listing → `View listing` link to that listing; multiple listings → `See N listings` button scrolling to `#up-listings-section` (`scroll-margin-top` clears both headers). Self view labels sections `YOUR STANDING, AS BUYERS SEE IT` / `YOUR LISTINGS` and shows a **Dashboard** (`/account`) header button.
- Initial `?lat=`/`?lng=` distance is only computed when both `lat` and `lng` are finite and in valid ranges (proxy validates `|lat| <= 90`, `|lng| <= 180`).

### Reviews & Write a review

- Public summary (`avg` on 1–5 scale, count, 5→1 distribution bars) and review cards (`reviewer_name`, date `d/m/yyyy` in Africa/Nairobi, 1–5 stars, comment). Never renders reviewer user ids.
- **Failure ≠ empty**: if summary or list fetch fails, the section renders an error card with **Retry** (or an inline warning when existing data remains), never `"No reviews yet"` on failure. `"No reviews yet"` only renders after a successful fetch returning `count === 0`.
- Pagination: `Show more reviews` loads `limit=10&offset=N` and dedupes by review id.
- **Write a review** eligibility (`GET /reviews/my-deals?seller_id=<id>`, auth-only, skipped for self):
  - Shown only for signed-in non-self viewers with at least one `already_reviewed === false` deal/chat item (`status === "conversation"` label `Talked in chat`, `released` label `Deal done`, etc.).
  - Honest eligibility notes for: no reviewable deals yet, all already reviewed (chat-only vs deals copy), or eligibility check failed.
  - Form validation & Flutter-identical strings:
    - No deal selected → `Please select a deal first.` (single pending deal preselects and renders summary box; multiple render `<select>`).
    - No star rating → `Please select a star rating before submitting.`
    - Star labels `Poor / Fair / Good / Great / Excellent` with emojis `😞 😐 🙂 😊 🤩`, accessible `radiogroup` with Arrow key navigation.
    - Comment counter and limit check use **Unicode code points** (`Array.from(str).length`), never silently truncate, and error with `Your comment is X characters. The limit is 500 - please shorten it.`
  - Submits `POST /api/profile/reviews` → upstream `POST /reviews/` (trailing slash preserved, `201`) body `{ deal_id, rating, comment }`. Upstream `409` (`You have already reviewed this deal`) is surfaced verbatim and keeps the modal open for retry/close.
  - On success the dialog shows its **Review Submitted! 🌟** confirmation until closed (`Done`, Escape, Close, or backdrop). Parent refreshes reviews, eligibility and profile using a snapshotted deal list so background eligibility refreshes cannot unmount the success state.

---

## 3. Proxy endpoints & security

Browser JavaScript never calls the FastAPI upstream directly and never sees access or refresh tokens.

### `app/api/listing/[...path]/route.ts` (chat & listing additions)

| Proxy path | Upstream | Auth | Notes |
| --- | --- | --- | --- |
| `GET listings-by-seller/{id}` | `GET /listings/?seller_id={id}&limit=40&lean=true` | Public | Returns `{ items }` capped at 40 |
| `GET negotiate/{id}/history` | `GET /negotiate/{id}/history` | Required | Optional `buyer_id` (`ID_RE` validated); server-side `threadFromDirect` shaping |
| `GET negotiate/{id}/read-status` | `GET /negotiate/{id}/read-status` | Required | Response shaped to only `{ buyer_last_read, seller_last_read }` |
| `POST negotiate/{id}/mark-read` | `POST /negotiate/{id}/mark-read` | Required | Body restricted to `{ up_to_message_id, buyer_id? }` (ids validated) |
| `POST stores/{id}/enquiries` | `POST /stores/{id}/enquiries` | Required | Body `{ content, listing_id?, client_msg_id? }`, 2–2000 code points, `client_msg_id` regex |
| `POST negotiate/direct-message` | `POST /negotiate/direct-message` | Required | Validated `listing_id`, `sender_role` (`buyer`/`seller`), `sender_id` (`ID_RE`), `content` 2–2000 code points |
| `GET auth/user/{id}/presence` | `GET /auth/user/{id}/presence` | Required | Shaped to `{ is_online, last_seen, last_seen_label }` |
| `POST negotiate/message` | *(removed)* | — | Returns 404 — Zeno broker send is not proxied |

### `app/api/profile/[...path]/route.ts`

| Proxy path | Upstream | Auth | Notes |
| --- | --- | --- | --- |
| `GET users/{id}` | `GET /auth/user/{id}` | Required | Optional `lat`/`lng` validation; strips `email`, tokens, `password_hash`, `is_admin`; resolves `profile_photo` URL |
| `GET presence/{id}` | `GET /auth/user/{id}/presence` | Required | Presence refresh |
| `GET reviews/summary/{id}` | `GET /reviews/summary/{id}` | Public | Seller review summary |
| `GET reviews/seller/{id}` | `GET /reviews/seller/{id}?limit=&offset=` | Public | `limit` 1–50 (default 10), `offset` 0–100000 (default 0); non-numeric rejected 400 |
| `GET reviews/my-deals` | `GET /reviews/my-deals?seller_id=` | Required | `seller_id` `ID_RE` validated |
| `POST reviews` | `POST /reviews/` | Required | Code-point `comment` ≤ 500, `rating` integer 1–5, `deal_id` non-empty (≤100 chars); forwards `{ deal_id, rating, comment }` |

### Shared protections

- **httpOnly cookies**: `broka_at` / `broka_rt` (`httpOnly`, `SameSite=Lax`, `Secure` on HTTPS); tokens never in response bodies.
- **CSRF**: all non-GET proxy calls require `X-Broka-Web: 1` and pass `crossSite(req)` (`Sec-Fetch-Site` same-origin check); cross-site requests return `403`.
- **Strict method+path allowlists**: anything else returns `404`. Body size limits enforced (`readJson`), JSON schema/field whitelisting before forwarding.
- **Transparent refresh rotation**: `callApi` refreshes via `/auth/token/refresh` once on upstream 401 and persists rotated cookies via `respond(..., req)`.
- **Input id regexes**: listing/user ids `[A-Za-z0-9-]{1,64}`, `client_msg_id` `[A-Za-z0-9_-]{8,64}`.
- **Anti-enumeration / privacy**: upstream private AI/broker history rows and media URLs are stripped before leaving the server; profile proxy strips account-only fields if upstream ever returns them on self lookups.

---

## Intentional scope boundaries

- **Media in chat is a mention, not a viewer**: photos, voice notes and files sent from the app display as `"open the BROKA app to see it"` — never raw media URLs or inline `<img>` fetches from chat rows.
- **Order summary bubbles are non-interactive tags**: `order_request` messages show an `Order update ·` tag with their text and never merge into adjacent text turns, but order acceptance/cancellation/payment actions remain in the storefront order workspace or BROKA app (no order-management endpoints are proxied here).
- **No Zeno broker chat**: unlike the previous placeholder, the listing chat is a direct buyer↔seller thread like `web/` storefront messaging — Zeno AI broker lines and private `via_ai` notes never appear, and sending never triggers an AI reply.
- **Payments / escrow CTA omitted while `PAYMENTS_SHOWN = false`**: profile track record shows Deals done, Listings and Disputed %, not Escrow success rate (matching Flutter's `payments_shown.dart` gate).
- **Location distance is permission-respecting**: distance on profile only appears when browser geolocation permission was already granted by the user on this origin.
- **Reviews only for real interactions**: chat review eligibility is governed entirely by upstream `my-deals` (`status: "conversation"` only when seller has answered in chat); the client never invents reviewability.

---

## Verification

Deterministic mock server: `tests/mock-broka-listing-api.mjs` (port `4014`), Playwright config `playwright.listing.config.ts` (`testMatch`: `listing-detail.spec.ts`, `direct-messaging.spec.ts`, `user-profile.spec.ts`).

Run locally (always build first so `next start` serves the latest bundle):

```bash
npx tsc --noEmit
npm run lint
npm run build
npm run test:listing
```

Also run regression suites `npm run test:auth`, `npm run test:sell`, `npm run test:store`.
