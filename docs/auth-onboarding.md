# Web sign up, log in and account session

Port of the BROKA Flutter app's onboarding and authentication screens
(`flutter_app/lib/screens/auth_screen.dart`, `selfie_camera_screen.dart`,
`password_reset_screen.dart`) to `broka-website`, screen for screen and step for step.

## Routes

| Route | Purpose |
| --- | --- |
| `/account` | Unified identity screen: Login tab, Create Account wizard, password reset sub-flow, and signed-in account hub. Reads `?mode=login\|register`, `?next=<internal path>` (open-redirect safe) and `?phone=<e164>`. |
| `/login` | Redirects to `/account?mode=login` (preserving `next`). |
| `/signup` | Redirects to `/account?mode=register` (preserving `next`). |
| `/api/auth/*` | Server-side proxy for the BROKA API auth endpoints. |

Signed-out users see the two-column identity layout (brand showcase + auth card).
After login, signup or password reset, if `next` is a safe internal path (for example
`/sell/listing` for the upcoming listing-posting phase) the user is taken straight
there; otherwise they land on the signed-in hub at `/account`.

## Screen map (mirrors Flutter)

- **Login:** phone + dial code, password with show/hide toggle, `Forgot password?`,
  `Enter BROKA`, tab switch and `New to BROKA? Create account`.
- **Register wizard (16 Flutter step IDs, Biometrics 15 skipped as in Flutter):**
  1. Account type (`buyer` / `buyer_seller`)
  2. Seller horizon — only for `buyer_seller` (`short_term` / `long_term`)
  3. Phone (`composeE164`, country picker, skippable via `Skip for now — verify later`)
  4. Verify SMS code (6-box OTP, auto-submits on completion, 120s resend cooldown,
     expiry countdown, skip link)
  5. Official name (Back returns to Phone directly when OTP was skipped from Phone)
  6. Preferred name (`nickname` for Zeno, optional)
  7. Email — address entry phase and Verify Email code phase (`Use a different email`,
     `Skip for now — add it later`)
  8. Password + confirm (minimum 6 characters, match check)
  9–13. Business Name, Category (`Other` custom text), Location, Description, and
  editable Business Name preview — **only** for `long_term` sellers
  14. Your Photo — required selfie via `SelfieCameraModal` (front camera, oval
  vignette, 400ms luminance lighting coach with Flutter thresholds, Laplacian
  sharpness blur advisory, `Retake` / `Use Photo` (`Use Anyway` if blurry), Escape
  to close, focus trap, and an upload fallback for browsers with no camera or
  denied permission)
  16. Confirm — summary card plus the three required legal declarations (all start
  unchecked; tapping the disabled `Activate Account` CTA explains what is missing).

- **Forgot password:** 4 screens (`Reset your password`, `Enter the code`,
  `Choose a new password`, `Password reset`), 60s resend cooldown, reset
  auto-submits and signs the user in with fresh tokens (other sessions revoked).

## Session & security model

- Tokens (`access_token`, `refresh_token`) never reach page JavaScript or
  `localStorage`. They are stored in httpOnly, `SameSite=Lax` cookies
  (`broka_at` 15 min, `broka_rt` 30 days) with `Secure` enabled on HTTPS requests.
- Browser calls go to `/api/auth/*` (same origin). Non-GET routes require
  `X-Broka-Web: 1` and reject cross-site `Sec-Fetch-Site` values (`403 CROSS_SITE`).
- Access tokens are renewed automatically once via `POST /auth/token/refresh`
  on 401 (or missing access cookie with a refresh cookie present); rotated
  refresh tokens returned by the API are written back to cookies. Sign-out
  revokes the refresh token upstream and clears cookies.
- Legal versions: `/api/auth/register` fetches `/auth/legal/current` live on the
  server and submits those exact `terms_version` and `privacy_version` values.
  Because current privacy version is `"unpublished"`, static hardcoding would break
  when versions change.
- `debug_code` (when an API without SMS provider returns one) is only forwarded by
  proxies when `VERCEL_ENV !== "production"`.
- Visitor IP is forwarded (`X-Forwarded-For`, plus `X-Broka-Storefront-Key` and
  `X-Broka-Client-IP` when `STOREFRONT_API_KEY` is set) so the API's per-IP OTP
  and login rate limits apply to the visitor rather than this server.

## Environment variables

- `BROKA_API_URL` (server-only): BROKA API base URL. Defaults to
  `https://api.production.broka.co.ke` (same default as Flutter `ApiService`).
  The old default `https://broka-api-development.up.railway.app` was retired
  (Railway edge responds `404 Application not found`); if `BROKA_API_URL` is still
  pointed at that retired host, the server automatically retries once against
  `https://api.production.broka.co.ke` on a Railway edge 404.
- `STOREFRONT_API_KEY` (optional, server-only): shared key for per-visitor
  storefront/rate-limit forwarding headers.
- Set `BROKA_API_URL=https://api.production.broka.co.ke` in Vercel project
  environment variables (Production and Preview).

## Verification

```bash
npm run build
npm run test:auth        # Playwright suite against tests/mock-broka-api.mjs (port 4011)
npm run test:a11y        # existing site-wide accessibility suite
```

`npm run test:auth` runs 18 tests covering buyer, short-term and long-term seller
branching, OTP/email verification and skips, selfie camera and upload paths, legal
gating, login + safe `next` redirects, password reset, CSRF and token-cookie
isolation, refresh rotation, and axe (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`,
`best-practice`) + horizontal/internal overflow checks at 375, 768 and 1280 px.
