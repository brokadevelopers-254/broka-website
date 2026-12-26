import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const MOCK_URL = "http://127.0.0.1:4014";
const FIXTURE_DIR = path.join(process.cwd(), "tests", "fixtures", "listing");

async function resetMock(
  request: APIRequestContext,
  options: Record<string, unknown> = {},
) {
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
  const body = await res.json();
  expect(body.signed_in).toBe(true);
  return body;
}

test.beforeEach(async ({ page }) => {
  await page.route("https://img.test/**", async (route) => {
    const name = path.basename(new URL(route.request().url()).pathname);
    const file = path.join(FIXTURE_DIR, name);
    if (fs.existsSync(file)) {
      await route.fulfill({ status: 200, contentType: "image/jpeg", body: fs.readFileSync(file) });
    } else {
      await route.fulfill({ status: 404, body: "missing fixture" });
    }
  });
  await page.route("https://videos.broka.co.ke/**", async (route) => {
    const url = route.request().url();
    if (url.endsWith(".webp") || url.endsWith(".jpg")) {
      await route.fulfill({
        status: 200,
        contentType: "image/jpeg",
        body: fs.readFileSync(path.join(FIXTURE_DIR, "escrow_thumb.jpg")),
      });
    } else {
      await route.abort();
    }
  });
});

test("renders all ProductScreen sections in app order and omits Zeno Insight and Zeno bubble", async ({ page, request }) => {
  await resetMock(request, { scenario: "default" });
  const response = await page.goto("/listings/listing-1", { waitUntil: "domcontentloaded" });
  expect(response?.status()).toBe(200);

  await expect(page.locator("#main")).toBeVisible();
  await expect(page.getByTestId("product-screen")).toBeVisible();
  await expect(page.getByTestId("product-header")).toContainText("ELECTRONICS");
  await expect(page.getByTestId("product-sale-badge")).toHaveText("DIRECT SALE");
  await expect(page.getByTestId("product-back")).toBeVisible();

  await expect(page.getByTestId("product-gallery")).toBeVisible();
  await expect(page.getByTestId("product-photo-counter")).toHaveText("1/1");
  await expect(page.getByTestId("product-date-badge")).toContainText("Listed Nov 14, 2026");
  await expect(page.getByRole("button", { name: "Next photo" })).toHaveCount(0);

  await expect(page.getByTestId("product-engagement")).toBeVisible();
  await expect(page.getByTestId("product-like")).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByTestId("product-save")).toHaveAttribute("aria-pressed", "false");

  await expect(page.getByTestId("product-title")).toHaveText("Oraimo Headphones");
  await expect(page.getByTestId("product-price")).toHaveText("KES 2,500");
  await expect(page.getByTestId("product-views")).toContainText("10 views");
  await expect(page.getByTestId("units-left")).toHaveText("Only 1 available");
  await expect(page.getByTestId("chip-category")).toContainText("Electronics");
  await expect(page.getByTestId("chip-location")).toContainText("Kahawa West, Nairobi");

  await expect(page.getByTestId("listing-details-card")).toContainText("DETAILS");
  await expect(page.getByTestId("listing-details-card")).toContainText("Condition");
  await expect(page.getByTestId("listing-details-card")).toContainText("Used");
  await expect(page.getByTestId("listing-details-card")).toContainText("Brand");
  await expect(page.getByTestId("listing-details-card")).toContainText("Oraimo");

  await expect(page.getByTestId("deal-term-price")).toContainText("Negotiable");
  await expect(page.getByTestId("deal-term-delivery")).toContainText("Seller delivers");

  const escrow = page.getByTestId("escrow-explainer");
  await expect(escrow).toBeVisible();
  await expect(escrow.locator("video")).toHaveCount(0);
  await escrow.getByRole("button", { name: "Play the escrow explainer video, 1 minute 15 seconds" }).click();
  await expect(escrow.locator("video")).toHaveCount(1);
  await expect(escrow.locator("video")).toHaveAttribute("src", "https://videos.broka.co.ke/education/escrow-explainer.mp4");

  await expect(page.getByTestId("seller-section")).toContainText("SELLER");
  await expect(page.getByTestId("seller-card-name")).toHaveText("Mwangi Peter");
  await expect(page.getByTestId("seller-card-phone-sign-in")).toContainText("Sign in to see the seller's number");
  await expect(page.getByTestId("standing-rating")).toContainText("6.7");
  await expect(page.getByTestId("standing-rating")).toContainText("/10");
  await expect(page.getByTestId("seller-standing")).toContainText("Measured by BROKA from the seller's deals and chats");

  await expect(page.getByTestId("product-map-section")).toHaveCount(0);
  await expect(page.getByTestId("product-description")).toContainText("The seller hasn't written a description.");
  await expect(page.getByTestId("product-report")).toContainText("Report a problem");

  await expect(page.getByTestId("product-cta-bar")).toContainText("KES 2,500");
  await expect(page.getByTestId("product-cta-bar")).toContainText("Negotiable · Pay with escrow");
  await expect(page.getByTestId("product-cta")).toHaveText("Start Negotiation");

  // Zeno Insight card and floating Zeno bubble are deliberately not ported.
  await expect(page.getByText("ZENO INSIGHT")).toHaveCount(0);
  await expect(page.getByText(/Ask Zeno about this listing/i)).toHaveCount(0);
  await expect(page.locator('[data-testid*="zeno" i]')).toHaveCount(0);
  const bodyText = await page.locator("body").innerText();
  expect(bodyText).not.toContain("Ask Zeno");

  // Product structured data kept for SEO.
  const jsonLd = await page.locator('script[type="application/ld+json"]').allInnerTexts();
  expect(jsonLd.join("\n")).toContain('"Product"');

  // Guests never trigger authenticated profile or engagement calls.
  const upstream = await mockState(request);
  const paths = upstream.requests.map((r: { path: string }) => r.path);
  expect(paths.some((p: string) => p.startsWith("/auth/user/") || p.endsWith("/engagement"))).toBe(false);
});

test("guest actions open the exact _AuthPromptSheet with correct post-login next destinations", async ({ page, request }) => {
  await resetMock(request);

  const cases: Array<{
    action: () => Promise<void>;
    reason: string;
    expectedNext: string;
  }> = [
    {
      action: async () => { await page.getByTestId("product-like").click(); },
      reason: "to like listings",
      expectedNext: "/listings/listing-1",
    },
    {
      action: async () => { await page.getByTestId("product-save").click(); },
      reason: "to save listings",
      expectedNext: "/listings/listing-1",
    },
    {
      action: async () => { await page.getByTestId("product-report").click(); },
      reason: "to report a problem with this listing",
      expectedNext: "/listings/listing-1?report=1",
    },
    {
      action: async () => { await page.getByTestId("product-cta").click(); },
      reason: "to start negotiating",
      expectedNext: "/listings/listing-1?chat=1",
    },
    {
      action: async () => { await page.getByTestId("seller-card-phone-sign-in").click(); },
      reason: "to see the seller's number",
      expectedNext: "/listings/listing-1",
    },
  ];

  for (let i = 0; i < cases.length; i++) {
    const c = cases[i]!;
    if (i === 0) await page.goto("/listings/listing-1");
    else await page.goto("/listings/listing-1");
    await c.action();
    const modal = page.getByTestId("auth-prompt-sheet");
    await expect(modal).toBeVisible();
    await expect(modal).toContainText(`Create a free account ${c.reason}`);
    await expect(modal).toContainText("Your phone number");
    await expect(modal).toContainText("A photo");
    await expect(modal).toContainText("A password");

    if (i === 0) {
      await modal.getByTestId("auth-gate-not-now").click();
      await expect(modal).toHaveCount(0);
      await c.action();
      await modal.getByTestId("auth-gate-continue").click();
    } else if (i === 1) {
      await page.keyboard.press("Escape");
      await expect(modal).toHaveCount(0);
      continue;
    } else {
      await modal.getByTestId("auth-gate-continue").click();
    }

    await expect.poll(() => {
      const u = new URL(page.url());
      return u.pathname === "/account" ? u.searchParams.get("next") : null;
    }).toBe(c.expectedNext);
  }
});

test("signed-in Like and Save toggle upstream with optimistic UI, rollback and snackbars", async ({ page, request }) => {
  await resetMock(request);
  await signIn(page);
  await page.goto("/listings/listing-1");
  await expect(page.getByTestId("standing-rating")).toBeVisible();

  await page.getByTestId("product-like").click();
  await expect(page.getByTestId("product-like")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("product-like")).toContainText("Liked");
  expect((await mockState(request)).liked).toBe(true);

  await page.getByTestId("product-like").click();
  await expect(page.getByTestId("product-like")).toHaveAttribute("aria-pressed", "false");
  expect((await mockState(request)).liked).toBe(false);

  // Save snackbar and toggle.
  await page.getByTestId("product-save").click();
  await expect(page.getByTestId("product-save")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("product-snackbar")).toHaveText("Saved - find it in your saved listings");
  expect((await mockState(request)).saved).toBe(true);
  await page.getByTestId("product-save").click();
  await expect(page.getByTestId("product-snackbar")).toHaveText("Removed from your saved items");

  // Failure rolls back optimistic like and surfaces the server message.
  await resetMock(request, { failLike: true });
  await page.reload();
  await expect(page.getByTestId("standing-rating")).toBeVisible();
  await page.getByTestId("product-like").click();
  await expect(page.getByTestId("product-snackbar")).toHaveText("Could not save like right now");
  await expect(page.getByTestId("product-like")).toHaveAttribute("aria-pressed", "false");
});

test("seller standing, business identity, phone copy, distance/map preview and multi-photo gallery", async ({ page, request, context }) => {
  await resetMock(request, { scenario: "rich" });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await signIn(page);
  await page.goto("/listings/listing-1?lat=-1.2805&lng=36.7505");

  await expect(page.getByTestId("seller-card-name")).toHaveText("Sound Hub Kenya");
  await expect(page.getByTestId("seller-card-official-name")).toContainText("Peter Mwangi");
  await expect(page.getByTestId("seller-card")).toContainText("28 deals completed");
  await expect(page.getByTestId("seller-card")).toContainText("Online now");
  await expect(page.getByTestId("seller-card")).toContainText("Since Mar 2025");

  await expect(page.getByTestId("standing-rating")).toContainText("8.6");
  await expect(page.getByTestId("standing-dcr")).toContainText("93%");
  await expect(page.getByTestId("standing-response")).toContainText("18m");
  await expect(page.getByTestId("standing-deal-time")).toContainText("6.0h");
  await expect(page.getByTestId("standing-deal-time")).toContainText("agreed to paid · 12 deals");

  await expect(page.getByTestId("seller-card-phone")).toContainText("+254 712 345 678");
  await expect(page.getByTestId("seller-card-phone").locator('a[href^="tel:"]').first()).toHaveAttribute("href", "tel:+254712345678");
  await page.getByTestId("seller-card-phone-copy").click();
  await expect(page.getByTestId("product-snackbar")).toHaveText("Number copied");

  await expect(page.getByTestId("chip-distance")).toContainText("km from you");
  await expect(page.getByTestId("product-map-section")).toBeVisible();
  await expect(page.getByTestId("product-map-section")).toContainText("±1 km accuracy");
  await expect(page.getByTestId("product-map-section")).toContainText("Seller in Kahawa West, Nairobi");
  await expect(page.getByTestId("product-map-section")).toContainText("by matatu, one way");
  await expect(page.getByTestId("product-map-section").locator("a")).toHaveAttribute("href", /google\.com\/maps\/dir/);

  await expect(page.getByTestId("product-photo-counter")).toHaveText("1/3");
  await page.getByRole("button", { name: "Next photo" }).click();
  await expect(page.getByTestId("product-photo-counter")).toHaveText("2/3");
  await page.getByRole("button", { name: "Photo 3", exact: true }).click();
  await expect(page.getByTestId("product-photo-counter")).toHaveText("3/3");
  await page.getByRole("button", { name: "Previous photo" }).click();
  await expect(page.getByTestId("product-photo-counter")).toHaveText("2/3");

  await expect(page.getByTestId("product-description")).toContainText("45-hour battery life");

  await page.getByRole("button", { name: "View seller Sound Hub Kenya" }).click();
  await expect(page).toHaveURL(/\/users\/seller-1$/);
  await expect(page.getByTestId("user-profile-screen")).toBeVisible();
  await expect(page.getByTestId("profile-display-name")).toHaveText("Peter");
  await expect(page.getByTestId("profile-business-name")).toContainText("Sound Hub Kenya");
  await page.goBack();
  await expect(page.getByTestId("product-screen")).toBeVisible();
});

test("Report a problem validates, sanitizes and forwards the payload and shows #reference; ?report=1 auto-opens", async ({ page, request }) => {
  await resetMock(request);
  await signIn(page);
  await page.goto("/listings/listing-1");

  await page.getByTestId("product-report").click();
  const modal = page.getByTestId("report-problem-modal");
  await expect(modal).toBeVisible();
  await expect(page.getByTestId("report-context")).toContainText("Oraimo Headphones · KES 2,500");
  await expect(page.locator("#ld-report-category")).toHaveValue("listing");
  await expect(page.getByTestId("severity-hint")).toHaveText("A reply within 3 days");

  await modal.getByRole("button", { name: "File complaint" }).click();
  await expect(modal.getByRole("alert")).toHaveText("Add a subject and a few details first.");

  await page.locator("#ld-report-category").selectOption("seller_conduct");
  await modal.getByRole("button", { name: "High", exact: true }).click();
  await expect(page.getByTestId("severity-hint")).toContainText("a reply within a day");
  await page.locator("#ld-report-subject").fill("Seller refused agreed meetup");
  await page.locator("#ld-report-body").fill("We agreed on a meeting point in town and the seller did not show up.");
  await modal.getByRole("button", { name: "File complaint" }).click();

  await expect(page.getByTestId("report-success")).toBeVisible();
  await expect(page.getByTestId("report-success")).toContainText("Complaint received");
  await expect(page.getByTestId("report-success")).toContainText("#A1B2C3");

  const sent = (await mockState(request)).feedback[0];
  expect(sent).toMatchObject({
    kind: "complaint",
    category: "seller_conduct",
    severity: "high",
    subject: "Seller refused agreed meetup",
    body: "We agreed on a meeting point in town and the seller did not show up.",
    related_listing_id: "listing-1",
    related_user_id: "seller-1",
  });
  expect(Object.keys(sent).sort()).toEqual([
    "body", "category", "id", "kind", "related_listing_id", "related_user_id", "reporter_id", "severity", "subject",
  ].sort());

  await page.getByTestId("report-success").getByRole("button", { name: "Done" }).click();
  await expect(modal).toHaveCount(0);

  await page.goto("/listings/listing-1?report=1");
  await expect(page.getByTestId("report-problem-modal")).toBeVisible();
});

test("Start Negotiation opens a direct buyer-seller thread (no Zeno broker) and ?chat=1 auto-opens", async ({ page, request }) => {
  await resetMock(request);
  await signIn(page);
  await page.goto("/listings/listing-1");

  await page.getByTestId("product-cta").click();
  const sheet = page.getByTestId("negotiation-sheet");
  await expect(sheet).toBeVisible();
  await expect(sheet.getByTestId("messaging-thread")).toBeVisible();
  const historyLog = page.getByTestId("negotiation-messages");
  await expect(historyLog).toContainText("Yes, it is available.");
  await expect(historyLog).toContainText("A photo - open the BROKA app to see it.");
  await expect(page.getByText("ZENO_BROKER_LINE", { exact: false })).toHaveCount(0);
  await expect(page.getByText("HIDDEN_VIA_AI_MESSAGE", { exact: false })).toHaveCount(0);
  await expect(page.getByText("DELETED_MESSAGE_SHOULD_NOT_APPEAR", { exact: false })).toHaveCount(0);

  // Server-side proxy shapes history: broker/AI rows and media URLs never reach browser JSON.
  const histRes = await page.request.get("/api/listing/negotiate/listing-1/history");
  expect(histRes.status()).toBe(200);
  const histBody = await histRes.text();
  expect(histBody).not.toContain("ZENO_BROKER_LINE");
  expect(histBody).not.toContain("HIDDEN_VIA_AI_MESSAGE");
  expect(histBody).not.toContain("media_url");
  expect(histBody).not.toContain("private-photo.jpg");

  await page.getByTestId("chat-input").fill("Can I get it for KES 2,100?");
  await sheet.getByTestId("chat-send").click();
  await expect(historyLog).toContainText("Can I get it for KES 2,100?");
  // No Zeno reply appears; the message is persisted as a direct message.
  await expect.poll(async () => {
    const st = await mockState(request);
    return st.requests.filter((r: { path: string }) => r.path === "/negotiate/direct-message").length;
  }).toBe(1);

  const st = await mockState(request);
  expect(st.requests.filter((r: { path: string }) => r.path === "/negotiate/message")).toHaveLength(0);
  const sent = st.requests.filter((r: { path: string }) => r.path === "/negotiate/direct-message");
  expect(sent[0].body).toMatchObject({
    listing_id: "listing-1",
    sender_role: "buyer",
    sender_id: "buyer-1",
    content: "Can I get it for KES 2,100?",
  });
  expect(typeof sent[0].body.client_msg_id).toBe("string");
  expect(st.requests.filter((r: { path: string }) => r.path === "/stores/store-1/enquiries")).toHaveLength(0);

  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);

  await page.goto("/listings/listing-1?chat=1");
  await expect(page.getByTestId("negotiation-sheet")).toBeVisible();
});

test("stock, land in-place terms, fixed-price Contact Seller and live auction variants", async ({ page, request }) => {
  // Multi-unit stock with low remaining fraction -> Selling fast + progressbar.
  await resetMock(request, { listingPatch: { quantity: 20, units_left: 1 } });
  await page.goto("/listings/listing-1");
  await expect(page.getByTestId("units-left")).toHaveText("1 of 20 items left");
  await expect(page.getByTestId("units-left-panel")).toHaveAttribute("data-stock-tone", "low");
  await expect(page.getByTestId("units-left-panel")).toContainText("Selling fast");
  await expect(page.getByRole("progressbar", { name: "Stock remaining" })).toHaveAttribute("aria-valuenow", "5");

  // Fixed price, pickup only -> Contact Seller.
  await resetMock(request, { scenario: "fixed" });
  await signIn(page);
  await page.goto("/listings/listing-1");
  await expect(page.getByTestId("deal-term-price")).toContainText("Fixed price");
  await expect(page.getByTestId("deal-term-delivery")).toContainText("Pickup only");
  await expect(page.getByTestId("product-cta")).toHaveText("Contact Seller");
  await page.getByTestId("product-cta").click();
  await expect(page.getByTestId("negotiation-sheet").getByTestId("messaging-thread")).toBeVisible();
  await expect(page.getByTestId("chat-input")).toBeVisible();
  await page.keyboard.press("Escape");

  // Land: Viewed on site, land size chip and Size row, acreage hidden from Details.
  await resetMock(request, { scenario: "land" });
  await page.goto("/listings/listing-1");
  await expect(page.getByTestId("deal-term-delivery")).toContainText("Viewed on site");
  await expect(page.getByTestId("deal-term-delivery")).toContainText("ownership passes by a title transfer");
  await expect(page.getByTestId("listing-details-card")).toContainText("Size");
  await expect(page.getByTestId("listing-details-card")).toContainText("Title ready");
  await expect(page.getByTestId("listing-details-card")).not.toContainText("Acreage");

  // Auction badge, CTA sublabel and no stock panel.
  await resetMock(request, { scenario: "auction" });
  await page.goto("/listings/listing-1");
  await expect(page.getByTestId("product-sale-badge")).toHaveText("⬤ LIVE AUCTION");
  await expect(page.getByTestId("product-cta")).toHaveText("Start Negotiation");
  await expect(page.getByTestId("product-cta-bar")).toContainText("Auction · Pay with escrow");
  await expect(page.getByTestId("deal-term-price")).toContainText("Auction");
  await expect(page.getByTestId("units-left-panel")).toHaveCount(0);
});

test("store product shows Visit Store alongside Start Negotiation", async ({ page, request }) => {
  await resetMock(request, { scenario: "store" });
  await page.goto("/listings/listing-1");
  await expect(page.getByTestId("product-visit-store")).toBeVisible();
  await expect(page.getByTestId("product-visit-store")).toContainText("Visit Store");
  await expect(page.getByTestId("product-visit-store")).toHaveAttribute("href", /sound-hub/);
  await expect(page.getByTestId("product-cta")).toHaveText("Start Negotiation");
});

test("sold-out, removed, owner reported-unavailable Still available, and owner counts match ProductScreen", async ({ page, request }) => {
  await resetMock(request, { scenario: "sold-out" });
  await page.goto("/listings/listing-1");
  await expect(page.getByTestId("product-unavailable")).toContainText("Sold out");
  await expect(page.getByTestId("product-unavailable")).toContainText("Every unit is sold.");
  await expect(page.getByTestId("product-cta-bar")).toHaveCount(0);

  await resetMock(request, { scenario: "cancelled" });
  await page.goto("/listings/listing-1");
  await expect(page.getByTestId("product-unavailable")).toContainText("Removed by the seller");
  await expect(page.getByTestId("product-unavailable")).toContainText("This listing is no longer on BROKA.");

  // Seller signs in to their own listing that a buyer reported unavailable.
  await resetMock(request, { scenario: "reported-owner" });
  await signIn(page, "0799999999");
  await page.goto("/listings/listing-1");
  await expect(page.getByTestId("product-my-counts")).toContainText("12 likes");
  await expect(page.getByTestId("product-my-counts")).toContainText("4 saves");
  await expect(page.getByTestId("product-like")).toHaveCount(0);
  await expect(page.getByTestId("product-report")).toHaveCount(0);
  await expect(page.getByTestId("escrow-explainer")).toHaveCount(0);
  await expect(page.getByTestId("seller-card-phone")).toContainText("+254 712 345 678");

  await expect(page.getByTestId("product-reported-sold-out")).toBeVisible();
  await expect(page.getByTestId("product-reported-sold-out")).toContainText("A buyer marked this unavailable");
  await page.getByTestId("product-still-available").click();
  await expect(page.getByTestId("product-snackbar")).toHaveText("Back on sale - buyers can see it again.");
  await expect(page.getByTestId("product-reported-sold-out")).toHaveCount(0);
  expect((await mockState(request)).reported_sold_out).toBe(false);
});

test("unknown listing id returns 404 and proxy blocks non-allowlisted or cross-site requests", async ({ page, request }) => {
  await resetMock(request);
  const missing = await page.goto("/listings/does-not-exist-999");
  expect(missing?.status()).toBe(404);

  const noHeader = await request.post("/api/listing/listings/listing-1/like", { data: {} });
  expect(noHeader.status()).toBe(403);

  const crossSite = await request.post("/api/listing/listings/listing-1/like", {
    headers: { "X-Broka-Web": "1", "Sec-Fetch-Site": "cross-site" },
    data: {},
  });
  expect(crossSite.status()).toBe(403);

  const notAllowlisted = await request.get("/api/listing/admin/users");
  expect(notAllowlisted.status()).toBe(404);

  // Unauthenticated upstream call through the proxy is rejected with 401.
  const guestProfile = await request.get("/api/listing/auth/user/seller-1");
  expect(guestProfile.status()).toBe(401);
});

test("WCAG 2.1 AA + best-practice axe checks pass with zero violations and no horizontal overflow", async ({ page, request }) => {
  await resetMock(request, { scenario: "rich" });
  const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"];

  for (const width of [375, 768, 1280]) {
    await page.setViewportSize({ width, height: 1000 });
    const res = await page.goto("/listings/listing-1?lat=-1.2805&lng=36.7505", { waitUntil: "networkidle" });
    expect(res?.status()).toBe(200);
    await expect(page.locator("#main")).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze();
    expect(violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.map((n) => n.target) }))).toEqual([]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(overflow).toBe(false);
  }

  // Modal dialogs are accessible too.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/listings/listing-1");
  await page.getByTestId("product-like").click();
  await expect(page.getByTestId("auth-prompt-sheet")).toBeVisible();
  const modalAxe = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(modalAxe.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) }))).toEqual([]);

  // Signed-in report modal axe check.
  await page.keyboard.press("Escape");
  await signIn(page);
  await page.goto("/listings/listing-1");
  await page.getByTestId("product-report").click();
  await expect(page.getByTestId("report-problem-modal")).toBeVisible();
  const reportAxe = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(reportAxe.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) }))).toEqual([]);
});

test("parity screenshots (run with PARITY_DIR set)", async ({ page, request }) => {
  test.skip(!process.env.PARITY_DIR, "Only runs during parity screenshot capture");
  const outDir = process.env.PARITY_DIR!;
  fs.mkdirSync(outDir, { recursive: true });
  await page.setViewportSize({ width: 390, height: 1400 });

  const hideSiteChrome = `
    header.hdr, footer, .ftr, .site-footer, .dl-band, body::after { display: none !important; }
    .ld-page { padding-top: 51px !important; }
    .ld-app-header { position: fixed !important; top: 0 !important; left: 0 !important; right: 0 !important; width: 100% !important; }
    .ld-cta-bar, .ld-bottom-state { position: fixed !important; bottom: 0 !important; }
  `;
  const positionBarFixed = `(() => {
    const bar = document.querySelector(".ld-cta-bar, .ld-bottom-state");
    if (bar) { bar.style.position = "fixed"; bar.style.bottom = "0px"; }
  })()`;

  // 01 top (scenario default, guest phone sign-in or signed-in? Flutter golden has phone row hidden at top so either).
  await resetMock(request, { scenario: "default" });
  await signIn(page);
  await page.goto("/listings/listing-1?lat=-1.2805&lng=36.7505", { waitUntil: "networkidle" });
  await expect(page.getByTestId("standing-rating")).toBeVisible();
  await page.addStyleTag({ content: hideSiteChrome });
  await page.evaluate((fn) => { eval(fn); window.scrollTo(0, 0); }, positionBarFixed);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(outDir, "01-listing-top.png"), fullPage: false });

  // 02 bottom: place Report a problem just above the fixed bottom CTA bar.
  await page.evaluate((fn) => {
    history.scrollRestoration = "manual";
    eval(fn);
    const report = document.querySelector('[data-testid="product-report"]');
    if (report) {
      const r = report.getBoundingClientRect();
      window.scrollTo(0, window.scrollY + r.bottom - window.innerHeight + 128);
    }
  }, positionBarFixed);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(outDir, "02-listing-bottom.png"), fullPage: false });

  // 03 rich seller + standing + map.
  await resetMock(request, { scenario: "rich" });
  await page.goto("/listings/listing-1?lat=-1.2805&lng=36.7505", { waitUntil: "networkidle" });
  await expect(page.getByTestId("standing-rating")).toContainText("8.6");
  await page.addStyleTag({ content: hideSiteChrome });
  await page.evaluate((fn) => {
    history.scrollRestoration = "manual";
    window.scrollTo(0, 0);
    eval(fn);
    const seller = document.querySelector('[data-testid="seller-section"]');
    if (seller) {
      const y = seller.getBoundingClientRect().top + window.scrollY;
      window.scrollTo(0, y - 56);
    }
  }, positionBarFixed);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(outDir, "03-listing-seller-map.png"), fullPage: false });

  // 04 sold out.
  await resetMock(request, { scenario: "sold-out" });
  await page.goto("/listings/listing-1?lat=-1.2805&lng=36.7505", { waitUntil: "networkidle" });
  await page.addStyleTag({ content: hideSiteChrome });
  await page.evaluate((fn) => { eval(fn); window.scrollTo(0, 0); }, positionBarFixed);
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(outDir, "04-listing-sold-out.png"), fullPage: false });

  // 05 store product.
  await resetMock(request, { scenario: "store" });
  await page.goto("/listings/listing-1?lat=-1.2805&lng=36.7505", { waitUntil: "networkidle" });
  await page.addStyleTag({ content: hideSiteChrome });
  await page.evaluate((fn) => { eval(fn); window.scrollTo(0, 0); }, positionBarFixed);
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(outDir, "05-listing-store-product.png"), fullPage: false });
});
