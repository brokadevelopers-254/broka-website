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

test("store product sends via /stores/{storeId}/enquiries, marks bounded watermark and shows Seen from API watermark", async ({ page, request }) => {
  await resetMock(request, { scenario: "store" });
  await signIn(page);
  await page.goto("/listings/listing-1");
  await page.getByTestId("product-cta").click();

  const sheet = page.getByTestId("negotiation-sheet");
  await expect(sheet.getByTestId("messaging-thread")).toBeVisible();

  // History is shaped: direct text + media mention only; broker/AI rows never appear.
  const log = page.getByTestId("negotiation-messages");
  await expect(log).toContainText("Yes, it is available.");
  await expect(log).toContainText("A photo - open the BROKA app to see it.");
  await expect(log).not.toContainText("ZENO_BROKER_LINE");
  await expect(log).not.toContainText("HIDDEN_VIA_AI_MESSAGE");
  await expect(log).not.toContainText("DELETED_MESSAGE");

  // Bounded read watermark: newest visible seller message id, never a timestamp.
  await expect.poll(async () => (await mockState(request)).markReadCalls.length).toBeGreaterThan(0);
  const markReqs = (await mockState(request)).requests.filter(
    (r: { path: string }) => r.path === "/negotiate/listing-1/mark-read",
  );
  expect(markReqs.length).toBeGreaterThan(0);
  expect(Object.keys(markReqs[0].body)).toEqual(["up_to_message_id"]);
  expect(markReqs[0].body.up_to_message_id).toBe("m-photo-1");
  // Never mark read as "seller" for the other side's messages.
  expect((await mockState(request)).buyerLastRead).toBeTruthy();

  await page.getByTestId("chat-input").fill("Hi, is delivery to Westlands possible?");
  await page.getByTestId("chat-send").click();

  // Optimistic bubble appears, then reconciles to stored Sent state (seller has not read yet).
  await expect(log).toContainText("Hi, is delivery to Westlands possible?");
  await expect(page.getByTestId("message-sent")).toBeVisible();
  await expect(page.getByTestId("message-seen")).toHaveCount(0);

  const enq = (await mockState(request)).requests.filter(
    (r: { path: string }) => r.path === "/stores/store-1/enquiries",
  );
  expect(enq).toHaveLength(1);
  expect(enq[0].body.content).toBe("Hi, is delivery to Westlands possible?");
  expect(enq[0].body.listing_id).toBe("listing-1");
  expect(typeof enq[0].body.client_msg_id).toBe("string");
  expect("sender_id" in enq[0].body).toBe(false);
  expect("sender_role" in enq[0].body).toBe(false);
  // Legacy broker endpoint never called.
  expect((await mockState(request)).requests.some((r: { path: string }) => r.path === "/negotiate/message")).toBe(false);

  // Seller reads up to buyer's latest message upstream -> next refresh shows Seen.
  await request.post(`${MOCK_URL}/__test/seller-read`);
  await page.getByTestId("chat-refresh").click();
  await expect(page.getByTestId("message-seen")).toBeVisible();
  await expect(page.getByTestId("message-seen")).toContainText("Seen");
  await expect(page.getByTestId("message-sent")).toHaveCount(0);
});

test("503 failure is retryable with the same client_msg_id and never duplicates a stored message", async ({ page, request }) => {
  // First case: failure before persistence.
  await resetMock(request, { scenario: "store", failEnquiryStatuses: [503] });
  await signIn(page);
  await page.goto("/listings/listing-1");
  await page.getByTestId("product-cta").click();
  await expect(page.getByTestId("negotiation-messages")).toContainText("Yes, it is available.");

  await page.getByTestId("chat-input").fill("Can you deliver on Saturday morning?");
  await page.getByTestId("chat-send").click();

  await expect(page.getByTestId("negotiation-sheet").getByRole("alert").filter({ hasText: "Not sent - BROKA couldn't take it just now." })).toBeVisible();
  await expect(page.getByTestId("chat-retry")).toBeVisible();
  await page.getByTestId("chat-retry").click();

  await expect(page.getByTestId("chat-retry")).toHaveCount(0);
  await expect(page.getByTestId("message-sent")).toBeVisible();

  let st = await mockState(request);
  const sentCalls = st.requests.filter((r: { path: string }) => r.path === "/stores/store-1/enquiries");
  expect(sentCalls).toHaveLength(2);
  expect(sentCalls[0].body.client_msg_id).toBe(sentCalls[1].body.client_msg_id);
  expect(st.messages.filter((m: { content: string }) => m.content === "Can you deliver on Saturday morning?")).toHaveLength(1);

  // Second case: upstream stored the write, but response failed -> Retry dedupes by client_msg_id.
  await page.keyboard.press("Escape");
  await resetMock(request, { scenario: "store", storeThenFailStatus: 503 });
  await page.goto("/listings/listing-1");
  await page.getByTestId("product-cta").click();
  await expect(page.getByTestId("negotiation-messages")).toContainText("Yes, it is available.");
  await page.getByTestId("chat-input").fill("Please keep one aside for me.");
  await page.getByTestId("chat-send").click();

  await expect(page.getByTestId("chat-retry")).toBeVisible();
  await page.getByTestId("chat-retry").click();
  await expect(page.getByTestId("chat-retry")).toHaveCount(0);
  await expect(page.getByTestId("message-sent")).toBeVisible();

  st = await mockState(request);
  const attempts = st.requests.filter((r: { path: string }) => r.path === "/stores/store-1/enquiries");
  expect(attempts).toHaveLength(2);
  expect(attempts[0].body.client_msg_id).toBe(attempts[1].body.client_msg_id);
  expect(st.messages.filter((m: { content: string }) => m.content === "Please keep one aside for me.")).toHaveLength(1);
});

test("429 rate limit shows friendly copy; 4xx non-retryable failure offers Edit back to composer", async ({ page, request }) => {
  await resetMock(request, { scenario: "store", failEnquiryStatuses: [429] });
  await signIn(page);
  await page.goto("/listings/listing-1");
  await page.getByTestId("product-cta").click();
  await expect(page.getByTestId("negotiation-messages")).toContainText("Yes, it is available.");

  await page.getByTestId("chat-input").fill("Are you open this weekend?");
  await page.getByTestId("chat-send").click();
  await expect(page.getByTestId("negotiation-sheet").getByRole("alert")).toContainText("Not sent - you've sent several messages in a short time. Wait a few minutes, then try again.");
  await expect(page.getByText(/12\/user|60\/IP|10min/)).toHaveCount(0);

  // Edit moves text back to composer and removes failed bubble.
  await page.getByTestId("chat-edit-failed").click();
  await expect(page.getByTestId("chat-input")).toHaveValue("Are you open this weekend?");
  await expect(page.getByTestId("chat-edit-failed")).toHaveCount(0);

  // Closed store -> 409 non-retryable: Edit shown, no Retry.
  await page.keyboard.press("Escape");
  await resetMock(request, { scenario: "store", storeOpen: false });
  await page.goto("/listings/listing-1");
  await page.getByTestId("product-cta").click();
  await expect(page.getByTestId("negotiation-messages")).toContainText("Yes, it is available.");
  await page.getByTestId("chat-input").fill("Hello, are you open?");
  await page.getByTestId("chat-send").click();
  await expect(page.getByTestId("negotiation-sheet").getByRole("alert")).toContainText("This store is closed for messages right now");
  await expect(page.getByTestId("chat-retry")).toHaveCount(0);
  await expect(page.getByTestId("chat-edit-failed")).toBeVisible();
});

test("401 during send re-prompts sign-in; drafts persist across close/reopen; starter chips fill composer", async ({ page, request }) => {
  await resetMock(request, { emptyDirectThread: true });
  await signIn(page);
  await page.goto("/listings/listing-1");
  await page.getByTestId("product-cta").click();
  await expect(page.getByTestId("negotiation-sheet")).toBeVisible();

  // Direct history is empty (only via_ai rows in mock) -> starter chips shown.
  const starters = page.getByTestId("chat-starter");
  await expect(starters).toHaveCount(3);
  await starters.first().click();
  await expect(page.getByTestId("chat-input")).toHaveValue("Is it still available?");

  await page.getByTestId("chat-input").fill("Draft kept for later");
  await page.getByTestId("chat-close").click();
  await expect(page.getByTestId("negotiation-sheet")).toHaveCount(0);

  await page.getByTestId("product-cta").click();
  await expect(page.getByTestId("chat-input")).toHaveValue("Draft kept for later");

  // Expired session on send (401 from proxy) -> re-auth prompt and text restored in draft.
  await page.route("**/api/listing/negotiate/direct-message", (route) =>
    route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({ error: { code: "SIGNED_OUT", message: "Sign in to continue." } }),
    }),
  );
  await page.getByTestId("chat-send").click();
  await expect(page.getByTestId("auth-prompt-sheet")).toBeVisible();
});

test("standalone /negotiate supports buyer chat, seller replies via buyer_id, sign-in gate and 404", async ({ page, request }) => {
  await resetMock(request);
  // Guest sees sign-in gate with exact next destination.
  const guestRes = await page.goto("/negotiate?listing=listing-1");
  expect(guestRes?.status()).toBe(200);
  await expect(page.getByTestId("negotiate-signin-gate")).toBeVisible();
  await expect(page.getByTestId("negotiate-signin-gate").getByRole("link", { name: "Sign in to message" })).toHaveAttribute(
    "href",
    `/account?next=${encodeURIComponent("/negotiate?listing=listing-1")}`,
  );

  // Buyer standalone chat sends via direct-message for personal listing.
  await signIn(page);
  await page.goto("/negotiate?listing=listing-1");
  await expect(page.getByTestId("messaging-thread")).toBeVisible();
  await expect(page.getByTestId("chat-back")).toHaveAttribute("href", "/listings/listing-1");
  await page.getByTestId("chat-input").fill("Hello from full page chat!");
  await page.getByTestId("chat-send").click();
  await expect(page.getByTestId("negotiation-messages")).toContainText("Hello from full page chat!");

  // Owner without buyer_id gets guidance; with buyer_id can reply as seller.
  await signIn(page, "0799999999");
  await page.goto("/negotiate?listing=listing-1");
  await expect(page.getByTestId("negotiate-owner-note")).toBeVisible();

  await page.goto("/negotiate?listing=listing-1&buyer_id=buyer-1");
  await expect(page.getByTestId("messaging-thread")).toBeVisible();
  await page.getByTestId("chat-input").fill("Yes, we can meet at the stage.");
  await page.getByTestId("chat-send").click();
  await expect(page.getByTestId("negotiation-messages")).toContainText("Yes, we can meet at the stage.");

  const st = await mockState(request);
  const sellerMsg = st.requests.find(
    (r: { path: string; body: { content?: string } }) =>
      r.path === "/negotiate/direct-message" && r.body.content === "Yes, we can meet at the stage.",
  );
  expect(sellerMsg).toBeTruthy();
  expect(sellerMsg.body).toMatchObject({
    listing_id: "listing-1",
    sender_role: "seller",
    sender_id: "seller-1",
    buyer_id: "buyer-1",
  });

  // Missing / unknown listing returns 404.
  const missing = await page.goto("/negotiate?listing=does-not-exist-999");
  expect(missing?.status()).toBe(404);

  // Proxy security for messaging routes.
  const cross = await page.context().request.post("/api/listing/negotiate/direct-message", {
    headers: { "X-Broka-Web": "1", "Sec-Fetch-Site": "cross-site" },
    data: { listing_id: "listing-1", sender_role: "seller", sender_id: "seller-1", content: "Cross site test" },
  });
  expect(cross.status()).toBe(403);
  const removedBroker = await page.context().request.post("/api/listing/negotiate/message", {
    headers: { "X-Broka-Web": "1" },
    data: { listing_id: "listing-1", content: "Should not be allowed" },
  });
  expect(removedBroker.status()).toBe(404);
});

test("messaging sheet and standalone chat pass axe WCAG 2.1 AA with zero horizontal overflow", async ({ page, request }) => {
  const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"];
  await resetMock(request, { scenario: "store" });
  await signIn(page);

  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/listings/listing-1");
    await page.getByTestId("product-cta").click();
    await expect(page.getByTestId("negotiation-sheet").getByTestId("messaging-thread")).toBeVisible();
    await expect(page.getByTestId("negotiation-messages")).toContainText("Yes, it is available.");
    const sheetAxe = await new AxeBuilder({ page }).withTags(tags).analyze();
    expect(sheetAxe.violations.map((v) => ({ id: v.id, help: v.help, nodes: v.nodes.map((n) => n.target) }))).toEqual([]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(overflow).toBe(false);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("negotiation-sheet")).toHaveCount(0);
  }

  await page.setViewportSize({ width: 375, height: 844 });
  await page.goto("/negotiate?listing=listing-1");
  await expect(page.getByTestId("messaging-thread")).toBeVisible();
  await expect(page.getByTestId("negotiation-messages")).toContainText("Yes, it is available.");
  const pageAxe = await new AxeBuilder({ page }).withTags(tags).analyze();
  expect(pageAxe.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) }))).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBe(false);
});
