import fs from "node:fs";
import path from "node:path";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

// Webstore parity for messaging and notifications: the account's Messages
// and Updates pages, the store owner's customer workspace, store-general
// conversations, browser-push opt-in and the service worker.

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

test("account Messages lists the buyer's conversations, with unread badges and the list beside the chat on desktop", async ({
  page,
  request,
}) => {
  await resetMock(request, { scenario: "store" });
  await signIn(page);

  await page.goto("/account/messages");
  await expect(page.getByTestId("inbox-view")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Messages", level: 1 })).toBeVisible();
  // The app's calling is promoted in the inbox, with a preview link.
  await expect(page.getByTestId("app-promo-calls")).toBeVisible();
  await expect(page.getByTestId("app-promo-cta-calls")).toHaveAttribute("href", "/download?feature=calls#calls");

  // Account tabs carry the summary counts.
  const tabs = page.getByTestId("account-tabs");
  await expect(tabs.getByRole("link", { name: /Messages/ })).toHaveAttribute("aria-current", "page");
  await expect(tabs.getByRole("link", { name: /Messages/ }).getByTestId("account-tab-badge")).toHaveText("1");

  // Buyer's own conversations only (the seller-side row is filtered out).
  const rows = page.getByTestId("conversation");
  await expect(rows).toHaveCount(2);
  await expect(page.getByTestId("inbox-view")).toContainText("Sound Hub Kenya");
  await expect(page.getByTestId("inbox-view")).toContainText("About Oraimo Headphones");
  await expect(page.getByTestId("unread").first()).toHaveText("1");
  await expect(page.getByTestId("inbox-view")).not.toContainText("Not the buyer's side");

  // The product conversation opens the chat page.
  await page.getByRole("link", { name: /About Oraimo Headphones/ }).click();
  await expect(page).toHaveURL(/\/negotiate\?listing=listing-1/);
  await expect(page.getByTestId("messaging-thread")).toBeVisible();
  await expect(page.getByTestId("negotiation-messages")).toContainText("Yes, it is available.");
  // Inside the chat, a slim promo points at voice/video calling in the app.
  await expect(page.locator(".msg-call-promo").getByTestId("app-promo-calls")).toBeVisible();
  await expect(page.locator(".msg-call-promo").getByTestId("app-promo-cta-calls")).toHaveAttribute(
    "href",
    "/download?feature=calls#calls",
  );

  // On a wide screen the buyer's conversations sit beside the open one.
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.locator(".neg-conv-panel")).toBeVisible();
  await expect(page.locator(".neg-conv-panel").getByTestId("conversation")).toHaveCount(2);
});

test("signed-out visitors are gated on Messages and Updates", async ({ page, request }) => {
  await resetMock(request);
  await page.goto("/account/messages");
  await expect(page.getByTestId("messages-signin-gate")).toBeVisible();
  await expect(page.getByTestId("messages-signin-gate").getByRole("link", { name: "Sign in" })).toHaveAttribute(
    "href",
    `/account?next=${encodeURIComponent("/account/messages")}`,
  );
  await page.goto("/account/notifications");
  await expect(page.getByTestId("updates-signin-gate")).toBeVisible();
});

test("Updates shows the order feed, marks it read and saves notification choices", async ({ page, request }) => {
  await resetMock(request);
  await signIn(page);

  await page.goto("/account/notifications");
  await expect(page.getByTestId("notification-center")).toBeVisible();
  await expect(page.getByTestId("updates").getByTestId("update")).toHaveCount(2);
  await expect(page.getByTestId("updates")).toContainText("New order in your store");
  await expect(page.locator(".mh-feed-item-unread")).toHaveCount(1);

  // Mark all read.
  await page.getByRole("button", { name: "Mark all read" }).click();
  await expect.poll(async () => (await mockState(request)).notifications.every((n: { read: boolean }) => n.read)).toBe(
    true,
  );
  await expect(page.locator(".mh-feed-item-unread")).toHaveCount(0);

  // Turn a text preference off: PATCH carries the change and the source.
  await page.getByTestId("pref-order_sms").click();
  await expect.poll(async () => (await mockState(request)).preferences.order_sms.enabled).toBe(false);
  await expect(page.getByTestId("pref-order_sms")).not.toBeChecked();
  const patches = (await mockState(request)).requests.filter(
    (r: { method: string; path: string }) => r.method === "PATCH" && r.path === "/notifications/preferences",
  );
  expect(patches.at(-1).body.order_sms).toBe(false);
  expect(patches.at(-1).body.source).toBe("settings");
  await expect(page.getByTestId("sms-preferences")).toContainText("Saved.");

  // Browser notifications unavailable on this API: the settings card says so, honestly.
  await expect(page.getByTestId("push-unavailable")).toBeVisible();
});

test("browser notifications opt-in appears when the API offers push, and /sw.js serves the worker", async ({
  page,
  request,
}) => {
  await resetMock(request, { pushEnabled: true });
  await signIn(page);
  await page.goto("/account/notifications");
  await expect(page.getByTestId("push-offer")).toBeVisible();
  await expect(page.getByTestId("push-offer")).toContainText("Enable order and message notifications");

  const sw = await request.get("/sw.js");
  expect(sw.ok()).toBe(true);
  expect(sw.headers()["content-type"]).toContain("application/javascript");
  expect(sw.headers()["service-worker-allowed"]).toBe("/");
  const source = await sw.text();
  expect(source).toContain("addEventListener('push'");
  expect(source).toContain("notificationclick");
  expect(source).toContain("/api/messaging/push/sync");
});

test("store owner workspace lists customers, opens a thread and replies as the store", async ({ page, request }) => {
  await resetMock(request, { scenario: "store" });
  await signIn(page, "0799999999");

  await page.goto("/store-manage/messages");
  await expect(page.getByTestId("seller-messages")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Conversations", level: 1 })).toBeVisible();
  await expect(page.getByTestId("seller-messages")).toContainText("1 waiting for a reply");
  await expect(page.getByTestId("app-promo-calls")).toBeVisible();

  const rows = page.getByTestId("store-thread");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Amina Wanjiku");
  await expect(rows.first()).toContainText("Waiting for your reply");
  await expect(rows.first()).toContainText("About Oraimo Headphones");

  await rows.first().click();
  await expect(page).toHaveURL(/\/store-manage\/messages\?store=store-1&buyer=buyer-1&product=listing-1/);
  await expect(page.getByTestId("messaging-thread")).toBeVisible();
  await expect(page.getByTestId("negotiation-messages")).toContainText("Yes, it is available.");

  await page.getByTestId("chat-input").fill("Yes, delivery to Westlands is KES 300.");
  await page.getByTestId("chat-send").click();
  await expect(page.getByTestId("negotiation-messages")).toContainText("Yes, delivery to Westlands is KES 300.");

  await expect
    .poll(async () => {
      const st = await mockState(request);
      return st.messages.some(
        (m: { role: string; sender_id?: string; content: string }) =>
          m.role === "seller" && m.sender_id === "seller-1" && m.content === "Yes, delivery to Westlands is KES 300.",
      );
    })
    .toBe(true);
  const sends = (await mockState(request)).requests.filter(
    (r: { method: string; path: string }) => r.method === "POST" && r.path === "/negotiate/direct-message",
  );
  expect(sends.at(-1).body).toMatchObject({
    listing_id: "listing-1",
    sender_role: "seller",
    sender_id: "seller-1",
    buyer_id: "buyer-1",
  });
});

test("a buyer messages a store directly at /negotiate?store= without a listing", async ({ page, request }) => {
  await resetMock(request, { scenario: "store" });
  await signIn(page);

  await page.goto("/negotiate?store=store-1");
  await expect(page.getByTestId("messaging-thread")).toBeVisible();
  await expect(page.getByTestId("messaging-thread")).toContainText("Sound Hub Kenya");
  await expect(page.getByTestId("app-promo-calls")).toBeVisible();

  await page.getByTestId("chat-input").fill("Hello, do you have wireless headphones in stock?");
  await page.getByTestId("chat-send").click();

  await expect.poll(async () => {
    const st = await mockState(request);
    return st.requests.filter(
      (r: { method: string; path: string }) => r.method === "POST" && r.path === "/stores/store-1/enquiries",
    ).length;
  }).toBeGreaterThan(0);
  const enq = (await mockState(request)).requests.filter(
    (r: { method: string; path: string }) => r.method === "POST" && r.path === "/stores/store-1/enquiries",
  );
  expect(enq.at(-1).body.content).toBe("Hello, do you have wireless headphones in stock?");
  expect(enq.at(-1).body.listing_id).toBeUndefined();
});

test("a photo and a document can be shared in a store conversation", async ({ page, request }) => {
  await resetMock(request, { scenario: "store" });
  await signIn(page);

  await page.goto("/negotiate?store=store-1");
  await expect(page.getByTestId("messaging-thread")).toBeVisible();

  // A photo picked with the paperclip shows at once, captioned with what was typed.
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  await page.getByTestId("chat-input").fill("This is the one");
  await page.getByTestId("chat-file-input").setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: png });

  const log = page.getByTestId("negotiation-messages");
  await expect(log.getByTestId("chat-image")).toBeVisible();
  await expect(log).toContainText("This is the one");
  await expect
    .poll(async () => {
      const st = await mockState(request);
      return st.messages.some(
        (m: { msg_type: string; content: string }) => m.msg_type === "image" && m.content === "This is the one",
      );
    })
    .toBe(true);

  // A document goes as a file card; its link streams the bytes through the proxy with the session.
  await page.getByTestId("chat-file-input").setInputFiles({
    name: "receipt.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 test receipt"),
  });
  const fileCard = log.getByTestId("chat-file").last();
  await expect(fileCard).toContainText("receipt.pdf");
  const href = await fileCard.getAttribute("href");
  expect(href).toMatch(/^\/api\/listing\/media\/chat-files\/[A-Za-z0-9-]+$/);
  const download = await page.request.get(href!);
  expect(download.status()).toBe(200);
  expect(download.headers()["content-type"]).toContain("application/pdf");
  expect(await download.text()).toContain("%PDF-1.4 test receipt");

  // A type the API does not accept never leaves the browser.
  await page.getByTestId("chat-file-input").setInputFiles({
    name: "setup.exe",
    mimeType: "application/x-msdownload",
    buffer: Buffer.from("MZ"),
  });
  await expect(page.getByTestId("chat-attach-errors")).toContainText("can't be sent");
});

test("the account hub links to Messages and Updates with unread badges", async ({ page, request }) => {
  await resetMock(request);
  await signIn(page);

  await page.goto("/account");
  await expect(page.getByTestId("signed-in-hub")).toBeVisible();
  await expect(page.getByTestId("account-tabs")).toBeVisible();
  await expect(page.getByTestId("account-messages-tile")).toHaveAttribute("href", "/account/messages");
  await expect(page.getByTestId("account-messages-tile").locator(".account-hub-badge")).toHaveText("1");
  await expect(page.getByTestId("account-updates-tile")).toHaveAttribute("href", "/account/notifications");
  await expect(page.getByTestId("account-updates-tile").locator(".account-hub-badge")).toHaveText("1");

  await page.getByTestId("account-updates-tile").click();
  await expect(page).toHaveURL(/\/account\/notifications/);
  await expect(page.getByTestId("notification-center")).toBeVisible();
});
