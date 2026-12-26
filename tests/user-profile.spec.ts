import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const MOCK_URL = "http://127.0.0.1:4014";
const FIXTURE_DIR = path.join(process.cwd(), "tests", "fixtures", "listing");

async function resetMock(request: APIRequestContext, options: Record<string, unknown> = {}) {
  const res = await request.post(`${MOCK_URL}/__test/reset`, { data: options });
  expect(res.ok()).toBe(true);
}

async function mockState(request: APIRequestContext) {
  const res = await request.get(`${MOCK_URL}/__test/state`);
  return res.json();
}

async function signIn(page: Page, phone = "0712345678") {
  const res = await page.context().request.post("/api/auth/login", {
    headers: { "X-Broka-Web": "1" },
    data: { phone, password: "Secret123" },
  });
  expect(res.status()).toBe(200);
}

test.beforeEach(async ({ page }) => {
  await page.route("https://img.test/**", async (route) => {
    const file = path.join(FIXTURE_DIR, "photo1.jpg");
    if (fs.existsSync(file)) {
      await route.fulfill({ status: 200, contentType: "image/jpeg", body: fs.readFileSync(file) });
    } else {
      await route.fulfill({ status: 200, body: "" });
    }
  });
});

test("signed-in buyer sees full identity, standing, track record (no escrow), reviews and listings", async ({ page, request, context }) => {
  await resetMock(request, { scenario: "rich" });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await signIn(page);
  await page.goto("/users/seller-1");

  await expect(page.getByTestId("user-profile-screen")).toBeVisible();
  // Sticky profile bar sits below fixed site header and never covers identity card.
  const boxes = await page.evaluate(() => {
    const hdr = document.querySelector("header.hdr")!.getBoundingClientRect();
    const bar = document.querySelector(".up-header")!.getBoundingClientRect();
    const card = document.querySelector(".up-identity-card")!.getBoundingClientRect();
    return { hdrBottom: hdr.bottom, barTop: bar.top, barBottom: bar.bottom, cardTop: card.top };
  });
  expect(boxes.barTop).toBeGreaterThanOrEqual(boxes.hdrBottom - 1);
  expect(boxes.cardTop).toBeGreaterThanOrEqual(boxes.barBottom - 1);
  await expect(page.getByTestId("profile-display-name")).toHaveText("Peter");
  await expect(page.getByTestId("profile-official-name")).toContainText("Peter Mwangi");
  await expect(page.getByTestId("profile-business-name")).toContainText("Sound Hub Kenya");
  await expect(page.getByTestId("profile-presence")).toContainText("Online now");
  await expect(page.getByTestId("profile-phone")).toContainText("+254 712 345 678");
  await expect(page.getByTestId("profile-phone").locator('a[href^="tel:"]')).toHaveAttribute("href", "tel:+254712345678");
  await expect(page.getByTestId("profile-signin-banner")).toHaveCount(0);

  await page.getByTestId("profile-phone-copy").click();
  await expect(page.getByTestId("profile-snackbar")).toHaveText("Number copied");

  await expect(page.getByTestId("profile-standing-section")).toBeVisible();
  await expect(page.getByTestId("standing-rating")).toContainText("8.6");
  await expect(page.getByTestId("standing-dcr")).toContainText("93%");

  const track = page.getByTestId("profile-track-record");
  await expect(track.getByTestId("fact-deals")).toHaveText("28");
  await expect(track.getByTestId("fact-listings")).toHaveText("3");
  await expect(track.getByTestId("fact-disputes")).toHaveText("2%");
  await expect(track).not.toContainText(/escrow/i);

  // Reviews summary, distribution and cards (reviewer ids never rendered).
  const summary = page.getByTestId("reviews-summary");
  await expect(summary).toContainText("4.5");
  await expect(summary).toContainText("4 reviews");
  await expect(page.getByTestId("review-card")).toHaveCount(4);
  await expect(page.getByTestId("profile-reviews-section")).toContainText("Wanjiru M.");
  await expect(page.getByTestId("profile-reviews-section")).toContainText("Item was exactly as described");
  await expect(page.getByTestId("profile-reviews-section")).not.toContainText("buyer-9");

  // Listings grid and See N listings CTA.
  const listingsBtn = page.getByTestId("profile-listings-button");
  await expect(listingsBtn).toContainText("See 3 listings");
  await listingsBtn.click();
  await expect(page.getByTestId("profile-listings-grid")).toBeVisible();
  await expect(page.getByTestId("profile-listing-card")).toHaveCount(3);
  await expect(page.getByTestId("profile-listing-card").first()).toHaveAttribute("href", "/listings/listing-1");

  // Card opens listing detail.
  await page.getByTestId("profile-listing-card").nth(1).click();
  await expect(page).toHaveURL(/\/listings\/listing-2$/);
  await expect(page.getByTestId("product-title")).toContainText("Soundcore R50i Earbuds");
});

test("geolocation permission (already granted) enriches distance; single listing renders View listing link", async ({ page, request, context }) => {
  await resetMock(request, { scenario: "rich", sellerListingCount: 1 });
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: -1.286, longitude: 36.76 });
  await signIn(page);
  await page.goto("/users/seller-1");

  await expect(page.getByTestId("profile-distance")).toContainText(/~[\d.]+ km away/);
  const cta = page.getByTestId("profile-listings-button");
  await expect(cta).toHaveText("View listing");
  await expect(cta).toHaveAttribute("href", "/listings/listing-1");
});

test("guest sees public reviews & listings with sign-in banner, never calls auth-gated profile, and 404 alias rules hold", async ({ page, request }) => {
  await resetMock(request, { scenario: "rich" });
  await page.goto("/users/seller-1");

  await expect(page.getByTestId("user-profile-screen")).toBeVisible();
  await expect(page.getByTestId("profile-signin-banner")).toBeVisible();
  await expect(page.getByTestId("profile-signin-banner").getByRole("link", { name: "Sign in" })).toHaveAttribute(
    "href",
    `/account?next=${encodeURIComponent("/users/seller-1")}`,
  );
  await expect(page.getByTestId("profile-phone")).toHaveCount(0);
  await expect(page.getByTestId("profile-presence")).toHaveCount(0);
  await expect(page.getByTestId("write-review")).toHaveCount(0);
  // Public reviews and listings are visible without sign-in.
  await expect(page.getByTestId("reviews-summary")).toBeVisible();
  await expect(page.getByTestId("profile-listings-grid")).toBeVisible();

  // Guest never triggers /auth/user/:id or my-deals upstream calls.
  const st = await mockState(request);
  const paths = st.requests.map((r: { path: string }) => r.path);
  expect(paths.some((p: string) => p.startsWith("/auth/user/") || p === "/reviews/my-deals")).toBe(false);

  // Alias /user-profile?user_id=... redirects to canonical /users/:id.
  await page.goto("/user-profile?user_id=seller-1");
  await expect(page).toHaveURL(/\/users\/seller-1$/);
  await expect(page.getByTestId("user-profile-screen")).toBeVisible();

  // Missing or malformed ids -> 404.
  expect((await page.goto("/user-profile"))?.status()).toBe(404);
  expect((await page.goto("/user-profile?user_id=bad%20id"))?.status()).toBe(404);
  expect((await page.goto("/users/bad%20id"))?.status()).toBe(404);

  // Proxy security: profile endpoints enforce auth, CSRF and allowlists.
  const guestProfile = await request.get("/api/profile/users/seller-1");
  expect(guestProfile.status()).toBe(401);
  const guestMyDeals = await request.get("/api/profile/reviews/my-deals?seller_id=seller-1");
  expect(guestMyDeals.status()).toBe(401);
  const crossPost = await request.post("/api/profile/reviews", {
    headers: { "X-Broka-Web": "1", "Sec-Fetch-Site": "cross-site" },
    data: { deal_id: "deal-101", rating: 5, comment: "Nice" },
  });
  expect(crossPost.status()).toBe(403);
  expect((await request.get("/api/profile/admin")).status()).toBe(404);

  // Signed-in profile fetch never leaks private fields like email.
  await signIn(page);
  const ownViaProxy = await page.request.get("/api/profile/users/seller-1");
  expect(ownViaProxy.status()).toBe(200);
  const pj = await ownViaProxy.text();
  expect(pj).not.toContain("mwangi@example.com");
  expect(pj).not.toContain("password_hash");
});

test("seller self-view shows Dashboard, YOUR LISTINGS, no Write a review and no eligibility call", async ({ page, request }) => {
  await resetMock(request, { scenario: "rich" });
  await signIn(page, "0799999999");
  await page.goto("/users/seller-1");

  await expect(page.getByTestId("profile-display-name")).toHaveText("Peter");
  await expect(page.getByTestId("profile-dashboard")).toBeVisible();
  await expect(page.getByTestId("profile-dashboard")).toHaveAttribute("href", "/account");
  await expect(page.getByTestId("profile-standing-section")).toContainText("YOUR STANDING, AS BUYERS SEE IT");
  await expect(page.getByTestId("profile-listings-section")).toContainText("YOUR LISTINGS");
  await expect(page.getByTestId("write-review")).toHaveCount(0);
  await expect(page.getByTestId("profile-listings-button")).toHaveCount(0);

  const st = await mockState(request);
  expect(st.requests.some((r: { path: string }) => r.path === "/reviews/my-deals")).toBe(false);
});

test("Write a review validates deal/rating/code-point limit and submits exact payload with updated summary", async ({ page, request }) => {
  await resetMock(request, { scenario: "rich" });
  await signIn(page);
  await page.goto("/users/seller-1");

  const writeBtn = page.getByTestId("write-review");
  await expect(writeBtn).toBeVisible();
  await writeBtn.click();

  const modal = page.getByTestId("review-modal");
  await expect(modal).toBeVisible();
  await expect(page.getByTestId("review-deal-select")).toBeVisible();

  // Deal required.
  await page.getByTestId("submit-review").click();
  await expect(page.getByTestId("review-error")).toHaveText("Please select a deal first.");

  await page.getByTestId("review-deal-select").selectOption("deal-101");
  await page.getByTestId("submit-review").click();
  await expect(page.getByTestId("review-error")).toHaveText("Please select a star rating before submitting.");

  // Star label + keyboard arrow navigation.
  await page.getByRole("radio", { name: "5 stars" }).click();
  await expect(modal.locator(".up-rating-label")).toHaveText("Excellent");
  await page.keyboard.press("ArrowLeft");
  await expect(modal.locator(".up-rating-label")).toHaveText("Great");
  await page.getByRole("radio", { name: "5 stars" }).click();

  // Code-point counting (emoji count as 1 each, never silently truncated).
  await page.getByTestId("review-comment").fill("😀".repeat(501));
  await expect(page.getByTestId("review-comment-count")).toHaveText("501/500");
  await page.getByTestId("submit-review").click();
  await expect(page.getByTestId("review-error")).toHaveText(
    "Your comment is 501 characters. The limit is 500 - please shorten it.",
  );

  const comment = "Item was exactly as described, very quick to respond!";
  await page.getByTestId("review-comment").fill(comment);
  await expect(page.getByTestId("review-comment-count")).toHaveText(`${Array.from(comment).length}/500`);
  await page.getByTestId("submit-review").click();

  await expect(page.getByTestId("review-success")).toBeVisible();
  await page.getByTestId("review-done").click();
  await expect(modal).toHaveCount(0);

  // Upstream received POST /reviews/ with trailing slash and exact payload.
  const st = await mockState(request);
  const posts = st.requests.filter((r: { method: string; path: string }) => r.method === "POST" && r.path === "/reviews/");
  expect(posts).toHaveLength(1);
  expect(posts[0].body).toEqual({ deal_id: "deal-101", rating: 5, comment });

  // New review and recomputed summary appear; deal-101 is no longer reviewable.
  await expect(page.getByTestId("reviews-summary")).toContainText("5 reviews");
  await expect(page.getByTestId("reviews-summary")).toContainText("4.6");
  await expect(page.getByTestId("review-card")).toHaveCount(5);
  await expect(page.getByTestId("review-card").first()).toContainText(comment);
  await expect(page.getByTestId("review-card").first()).toContainText("Amina");
});

test("single reviewable deal, 409 duplicate handling, and Write button disappears once all reviewed", async ({ page, request }) => {
  const singleDeal = [
    {
      deal_id: "deal-101",
      seller_id: "seller-1",
      buyer_id: "buyer-1",
      listing_name: "Oraimo Headphones",
      store_name: "Sound Hub Kenya",
      agreed_price: 2300,
      status: "released",
      created_at: "2026-12-20T10:00:00Z",
      already_reviewed: false,
    },
  ];
  await resetMock(request, { scenario: "rich", myDeals: singleDeal });
  await signIn(page);
  await page.goto("/users/seller-1");

  await page.getByTestId("write-review").click();
  await expect(page.getByTestId("review-picked-deal")).toContainText("Oraimo Headphones");
  await expect(page.getByTestId("review-deal-select")).toHaveCount(0);

  await page.getByRole("radio", { name: "5 stars" }).click();
  await page.getByTestId("review-comment").fill("Great seller!");

  // Simulate race-condition 409 from upstream once.
  let failOnce = true;
  await page.route("**/api/profile/reviews", async (route) => {
    if (failOnce) {
      failOnce = false;
      await route.fulfill({
        status: 409,
        contentType: "application/json",
        body: JSON.stringify({ detail: "You have already reviewed this deal" }),
      });
    } else {
      await route.continue();
    }
  });
  await page.getByTestId("submit-review").click();
  await expect(page.getByTestId("review-error")).toHaveText("You have already reviewed this deal");
  await expect(page.getByTestId("review-modal")).toBeVisible();

  await page.getByTestId("submit-review").click();
  await expect(page.getByTestId("review-success")).toBeVisible();
  await page.getByTestId("review-done").click();

  await expect(page.getByTestId("write-review")).toHaveCount(0);
  await expect(page.getByTestId("review-eligibility")).toContainText("You've reviewed");
});

test("review fetch failure shows error + Retry (never 'No reviews yet'); empty deals eligibility note", async ({ page, request }) => {
  await resetMock(request, { scenario: "rich", failReviews: true });
  await signIn(page);
  await page.goto("/users/seller-1");

  await expect(page.getByTestId("reviews-error")).toBeVisible();
  await expect(page.getByTestId("profile-reviews-section")).not.toContainText("No reviews yet");

  // Recover upstream and retry.
  await resetMock(request, { scenario: "rich" });
  await page.getByTestId("reviews-retry").click();
  await expect(page.getByTestId("reviews-summary")).toBeVisible();

  // Empty reviewable deals -> eligibility note, no Write button.
  await resetMock(request, { scenario: "rich", emptyMyDeals: true });
  await page.reload();
  await expect(page.getByTestId("review-eligibility")).toContainText("You can review Peter once you've talked in a chat");
  await expect(page.getByTestId("write-review")).toHaveCount(0);

  // Eligibility failure shows its own honest note.
  await resetMock(request, { scenario: "rich", failMyDeals: true });
  await page.reload();
  await expect(page.getByTestId("review-eligibility")).toContainText("Couldn't check whether you can review Peter");
  await expect(page.getByTestId("write-review")).toHaveCount(0);
});

test("profile page and review modal pass axe WCAG 2.1 AA with zero horizontal overflow", async ({ page, request }) => {
  const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"];
  await resetMock(request, { scenario: "rich" });
  await signIn(page);

  for (const width of [375, 768, 1280]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/users/seller-1", { waitUntil: "networkidle" });
    await expect(page.getByTestId("reviews-summary")).toBeVisible();
    await expect(page.getByTestId("write-review")).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze();
    expect(violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.map((n) => n.target) }))).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBe(false);
  }

  await page.setViewportSize({ width: 375, height: 844 });
  await page.goto("/users/seller-1");
  await page.getByTestId("write-review").click();
  await expect(page.getByTestId("review-modal")).toBeVisible();
  const modalAxe = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(modalAxe.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) }))).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBe(false);
});
