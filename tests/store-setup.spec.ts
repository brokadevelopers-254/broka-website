import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import path from "node:path";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";

const MOCK_API = "http://127.0.0.1:4013";
const APP_ORIGIN = "http://127.0.0.1:3013";
const SHOT_DIR =
  process.env.STORE_SHOT_DIR ||
  path.resolve(process.cwd(), "..", "store-web-screenshots");

async function resetMock(request: import("@playwright/test").APIRequestContext, config: Record<string, unknown> = {}) {
  const r = await request.post(`${MOCK_API}/__test/reset`);
  expect(r.ok()).toBe(true);
  if (Object.keys(config).length) {
    const c = await request.post(`${MOCK_API}/__test/config`, { data: config });
    expect(c.ok()).toBe(true);
  }
}

async function configMock(request: import("@playwright/test").APIRequestContext, config: Record<string, unknown>) {
  const c = await request.post(`${MOCK_API}/__test/config`, { data: config });
  expect(c.ok()).toBe(true);
}

async function mockState(request: import("@playwright/test").APIRequestContext) {
  const r = await request.get(`${MOCK_API}/__test/state`);
  expect(r.ok()).toBe(true);
  return (await r.json()) as {
    user: Record<string, unknown>;
    store: Record<string, unknown> | null;
    createdStores: Array<Record<string, unknown>>;
    createPayloads: Array<Record<string, unknown>>;
    createHeaders: Array<{ idempotencyKey: string | null }>;
    patchPayloads: Array<Record<string, unknown>>;
    mediaUploads: Array<{ id: string; purpose: string }>;
    shareEvents: Array<{ channel: string; surface: string }>;
    upgrades: Array<Record<string, unknown>>;
    billingPayCount: number;
    billingPayHeaders: Array<string | null>;
  };
}

async function signIn(context: BrowserContext) {
  const res = await context.request.post(`${APP_ORIGIN}/api/auth/login`, {
    headers: { "X-Broka-Web": "1" },
    data: { phone: "0712345678", password: "Secret123" },
  });
  expect(res.ok()).toBe(true);
}

async function clearStoreDrafts(page: Page) {
  // Leave /store-setup first so its pagehide flush unmounts before we clear storage.
  if (!page.url().startsWith(`${APP_ORIGIN}/store-explainer`)) {
    await page.goto("/store-explainer");
  }
  await page.evaluate(async () => {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith("store_setup_draft_v1")) localStorage.removeItem(key);
    }
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase("broka_store_draft_media_v1");
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    });
  });
}

async function makeJpeg(page: Page, color = "#c89b3c"): Promise<Buffer> {
  const dataUrl = await page.evaluate((c) => {
    const cv = document.createElement("canvas");
    cv.width = 640;
    cv.height = 420;
    const ctx = cv.getContext("2d")!;
    const grad = ctx.createLinearGradient(0, 0, 640, 420);
    grad.addColorStop(0, "#172554");
    grad.addColorStop(1, "#0f172a");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 640, 420);
    // Storefront facade and signboard.
    ctx.fillStyle = c;
    ctx.fillRect(70, 120, 500, 250);
    ctx.fillStyle = "#111d35";
    ctx.fillRect(95, 70, 450, 62);
    ctx.fillStyle = "#e3d9f7";
    ctx.font = "bold 28px sans-serif";
    ctx.fillText("BROKA STORE", 225, 111);
    // Awning stripes.
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? "#e2e8f0" : c;
      ctx.fillRect(70 + i * 62.5, 132, 62.5, 38);
    }
    // Windows and door.
    ctx.fillStyle = "#93c5fd";
    ctx.fillRect(110, 200, 130, 120);
    ctx.fillRect(400, 200, 130, 120);
    ctx.fillStyle = "#312e81";
    ctx.fillRect(275, 200, 90, 170);
    return cv.toDataURL("image/jpeg", 0.88);
  }, color);
  return Buffer.from(dataUrl.split(",")[1]!, "base64");
}

async function expectAxeClean(page: Page, label: string) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const serious = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(
    serious.map((v) => ({
      screen: label,
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.slice(0, 4).map((n) => ({ target: n.target, summary: n.failureSummary })),
    })),
  ).toEqual([]);
}

async function currentStep(page: Page): Promise<string | null> {
  return page.getByTestId("store-wizard-frame").getAttribute("data-step");
}

async function nextStep(page: Page) {
  await page.getByTestId("store-next").click();
}

async function advanceTo(page: Page, target: string) {
  for (let guard = 0; guard < 16; guard++) {
    const cur = await currentStep(page);
    if (cur === target) {
      await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", target);
      return;
    }
    if (cur === "link") {
      await expect(page.getByTestId("link-status-region")).toContainText("is available", { timeout: 10_000 });
    }
    if (cur === "location") {
      await page.getByTestId("county-picker").click();
      await page.getByTestId("list-picker-modal").getByRole("option", { name: "Nairobi", exact: true }).click();
      await page.getByTestId("area-picker").click();
      await page.getByTestId("list-picker-modal").getByRole("option", { name: "Westlands", exact: true }).click();
    }
    if (cur === "photos") {
      const hasOne = (await page.getByTestId("store-photo-0").count()) > 0;
      if (!hasOne) {
        await page.getByTestId("photo-file-input").setInputFiles({
          name: "shop-1.jpg",
          mimeType: "image/jpeg",
          buffer: await makeJpeg(page, "#c89b3c"),
        });
        await expect(page.getByTestId("store-photo-0")).toHaveAttribute("data-upload-status", "done");
      }
    }
    await nextStep(page);
    await expect(page.getByTestId("store-wizard-frame")).not.toHaveAttribute("data-step", String(cur));
  }
  throw new Error(`Could not advance to store setup step: ${target}`);
}

test.describe("online store setup", () => {
  test("signed-out visitors are sent to login and back; explainer is public", async ({ page }) => {
    for (const route of ["/store-setup", "/store-manage", "/create-store"]) {
      await page.goto(route);
      await expect(page).toHaveURL(/\/account\?next=/);
    }
    await page.goto("/store-explainer");
    await expect(page.getByTestId("store-explainer")).toBeVisible();
    await expect(page.getByRole("heading", { name: /Your whole shop,/ })).toBeVisible();
    await page.getByTestId("store-explainer-cta").click();
    await expect(page).toHaveURL(/\/account\?next=%2Fstore-setup|\/account\?next=\/store-setup/);
  });

  test("StoreEntry routing, explainer seen flag and My Store no-store screen", async ({ page, context, request }) => {
    await resetMock(request, { storeOffer: null });
    await signIn(context);

    await page.goto("/account");
    const myStoreTile = page.getByTestId("account-open-my-store");
    await expect(myStoreTile).toBeVisible();
    await myStoreTile.click();

    // First visit with no store opens the explainer and marks it seen.
    await expect(page).toHaveURL(/\/store-explainer$/);
    await expect(page.getByTestId("store-explainer")).toBeVisible();
    await expect(page.getByTestId("store-explainer-cta-note")).toHaveText("Takes a few minutes");
    const seen = await page.evaluate(() => localStorage.getItem("store_explainer_seen"));
    expect(seen).toBe("true");
    await expectAxeClean(page, "store-explainer");

    await page.getByTestId("store-explainer-cta").click();
    await expect(page).toHaveURL(/\/store-setup$/);
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "type");

    // Second entry from hub goes straight to My Store (no store -> setup CTA).
    await page.goto("/account");
    await page.getByTestId("account-open-my-store").click();
    await expect(page).toHaveURL(/\/store-manage$/);
    await expect(page.getByTestId("my-store-no-store")).toBeVisible();
    await clearStoreDrafts(page);
    await page.goto("/store-manage");
    await expect(page.getByTestId("my-store-no-store")).toBeVisible();
    await expect(page.getByTestId("open-store-setup")).toHaveText("Set up my store");
  });

  test("an existing store owner is offered their store, never a second one", async ({ page, context, request }) => {
    // Image 2 (2026-12-27): a signed-in seller who already runs a shop was
    // still shown "Open online store" everywhere. Every entry point must
    // read "My store" and go to /store-manage instead.
    await resetMock(request, {
      store: {
        id: "store-owner-1",
        name: "Clanix Electronics",
        slug: "clanix-electronics",
        url: "https://broka.co.ke/store/clanix-electronics",
        category: "Electronics",
        categories: ["Electronics"],
        listing_count: 12,
        is_active: true,
        billing: { active: false, plan_id: null, listings: null, monthly_price: null, paid_until: null, setup_fee_paid: false },
      },
    });
    await signIn(context);

    await page.goto("/", { waitUntil: "networkidle" });
    const hero = page.getByTestId("hero-store-cta");
    await expect(hero).toHaveText(/Open my store/);
    await expect(hero).toHaveAttribute("href", "/store-manage");

    const dockStore = page.locator(".hp-dock-store");
    await expect(dockStore).toHaveText(/My store/);
    await expect(dockStore).toHaveAttribute("href", "/store-manage");

    await page.getByRole("button", { name: "Open menu" }).click();
    const drawerStore = page.locator("#mobile-nav .mobile-nav-store");
    await expect(drawerStore).toContainText("My store");
    await expect(drawerStore).toHaveAttribute("href", "/store-manage");

    // The home page hides the footer CTA (its own hero carries it); /browse shows it.
    await page.goto("/browse", { waitUntil: "networkidle" });
    const footerLink = page.locator(".ftr-cta-actions").getByRole("link", { name: "Open my store" });
    await expect(footerLink).toHaveAttribute("href", "/store-manage");
    await expect(page.locator(".ftr-cta-title")).toHaveText("Post a listing. Grow your online store.");

    await page.goto("/account");
    const tile = page.getByTestId("account-open-my-store");
    await expect(tile).toContainText("Manage my store");
    await expect(tile).toHaveAttribute("href", "/store-manage");

    await page.goto("/stores", { waitUntil: "networkidle" });
    const directoryCta = page.getByTestId("directory-store-cta");
    await expect(directoryCta).toHaveText(/Manage my store/);
    await expect(directoryCta).toHaveAttribute("href", "/store-manage");

    // The sell page used to hard-code "Open your online store" as its primary
    // action. Listing creation is always first; a shop owner manages the shop
    // they already have instead of being offered another one.
    await page.goto("/sell", { waitUntil: "networkidle" });
    const sellActions = page.locator(".page-hero-actions a");
    await expect(sellActions.first()).toHaveText(/Create a listing/);
    await expect(sellActions.first()).toHaveAttribute("href", "/sell/listing");
    const sellStoreCta = page.getByTestId("sell-hero-store-cta");
    await expect(sellStoreCta).toHaveText(/Manage my store/);
    await expect(sellStoreCta).toHaveAttribute("href", "/store-manage");
    await expect(page.locator("main")).not.toContainText("Open your online store");

    const sellPaths = page.locator(".sell-route-path");
    await expect(sellPaths.first()).toContainText("Create a listing");
    await expect(sellPaths.nth(1)).toContainText("Manage your online store");
    await expect(sellPaths.nth(1).getByRole("link")).toHaveAttribute("href", "/store-manage");
    await expect(sellPaths.nth(2).getByRole("link")).toHaveText(/Go to your account/);
  });

  test("the sell page leads with creating a listing and offers a store second", async ({ page, request }) => {
    await resetMock(request);
    await page.goto("/sell", { waitUntil: "networkidle" });

    const sellActions = page.locator(".page-hero-actions a");
    await expect(sellActions.first()).toHaveText(/Create a listing/);
    await expect(sellActions.first()).toHaveAttribute("href", "/sell/listing");
    const storeCta = page.getByTestId("sell-hero-store-cta");
    await expect(storeCta).toHaveText(/Open your online store/);
    await expect(storeCta).toHaveAttribute("href", "/store-entry");

    const sellPaths = page.locator(".sell-route-path");
    await expect(sellPaths.first()).toContainText("Create a listing");
    await expect(sellPaths.nth(1)).toContainText("Open your online store");
    await expect(sellPaths.nth(2).getByRole("link")).toHaveText(/Sign in to message buyers/);
  });

  test("needsBusiness gate and 5-step business setup with validations and prefill", async ({ page, context, request }) => {
    await resetMock(request, {
      storeOffer: null,
      user: {
        account_type: "buyer",
        seller_tier: null,
        business_name: null,
        business_category: null,
        business_location: null,
        business_description: null,
      },
    });
    await signIn(context);
    await page.goto("/store-setup");

    await expect(page.getByTestId("store-needs-business")).toBeVisible();
    await expect(page.getByTestId("store-needs-business")).toContainText("Your account is set up to buy.");
    await expectAxeClean(page, "needs-business-buyer");

    await page.getByTestId("setup-my-business").click();
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "biz-name");

    // Validation on empty name.
    await nextStep(page);
    await expect(page.getByTestId("store-error")).toHaveText("Please enter your business name");
    await page.getByTestId("business-name-field").fill("Mwangi Kicks & More");
    await nextStep(page);

    // Category with custom Other text and validation.
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "biz-category");
    await page.getByTestId("business-category-Electronics").click();
    await nextStep(page);
    await expect(page.getByTestId("store-error")).toHaveText("Select at least one category for what you sell");
    await page.getByTestId("business-category-Other").click();
    await nextStep(page);
    await expect(page.getByTestId("store-error")).toHaveText("Describe what you sell in the Other category");
    await page.getByTestId("business-other-category-field").fill("Handmade Leather Goods");
    await nextStep(page);

    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "biz-location");
    await nextStep(page);
    await expect(page.getByTestId("store-error")).toHaveText("Please enter your immediate location");
    await page.getByTestId("business-location-field").fill("Luthuli Avenue, Nairobi");
    await nextStep(page);

    // Skip description then edit from preview row.
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "biz-description");
    await page.getByTestId("business-skip-description").click();
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "biz-preview");
    await expect(page.getByTestId("business-step-preview")).toContainText("Mwangi Kicks & More · Handmade Leather Goods · Luthuli Avenue, Nairobi");

    await page.getByRole("button", { name: /Description Not added/ }).click();
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "biz-description");
    await page.getByTestId("business-description-field").fill("Hand-stitched leather bags and shoes.");
    await nextStep(page);
    await expect(page.getByTestId("business-step-preview")).toContainText("Not quite right? Tap any part to change it.");

    await expectAxeClean(page, "business-setup-preview");
    await page.getByTestId("store-next").click(); // "On to my store"

    // Wizard reloads owner profile prefilled at step type.
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "type");
    await nextStep(page);
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "name");
    await expect(page.getByTestId("store-name-field")).toHaveValue("Mwangi Kicks & More");
    await nextStep(page);
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "link");
    await expect(page.getByTestId("store-link-field")).toHaveValue("mwangi-kicks-more");

    const st = await mockState(request);
    expect(st.upgrades).toHaveLength(1);
    expect(st.upgrades[0]).toMatchObject({
      seller_tier: "long_term",
      business_name: "Mwangi Kicks & More",
      business_category: "Handmade Leather Goods",
      business_location: "Luthuli Avenue, Nairobi",
      business_description: "Hand-stitched leather bags and shoes.",
    });

    // Short-term seller gate shows the seller-specific copy.
    await resetMock(request, {
      user: { account_type: "buyer_seller", seller_tier: "short_term", business_name: null },
    });
    await page.goto("/store-setup");
    await expect(page.getByTestId("store-needs-business")).toContainText("You sell a few items at a time.");
  });

  test("full physical store wizard happy path, review rows, launch payload, share and My Store", async ({ page, context, request }) => {
    await resetMock(request, { storeOffer: null });
    await signIn(context);
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: -1.2635, longitude: 36.8015 });
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);

    await page.goto("/store-setup");
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "type");
    await expect(page.getByTestId("store-wizard-bar")).toHaveAttribute("aria-valuemax", "11");
    await expectAxeClean(page, "store-type-step");

    await nextStep(page); // name (prefilled Clanix Electronics -> clanix-electronics)
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "name");
    await expect(page.getByTestId("store-name-field")).toHaveValue("Clanix Electronics");
    await expect(page.getByTestId("store-name-preview")).toContainText("Clanix Electronics");

    await nextStep(page); // link
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "link");
    const linkField = page.getByTestId("store-link-field");
    await linkField.fill("ab");
    await nextStep(page);
    await expect(page.getByTestId("store-error")).toContainText("Use at least 3 characters.");

    await linkField.fill("TAKEN Shop!!"); // filtered lowercase [a-z0-9-]
    await expect(linkField).toHaveValue("takenshop");
    await linkField.fill("taken-shop");
    await expect(page.getByTestId("link-status-region")).toContainText("That store link is already taken.", { timeout: 10_000 });
    await expectAxeClean(page, "link-taken");

    await page.getByTestId("use-suggested-link").click();
    await expect(linkField).toHaveValue("taken-shop-shop");
    await expect(page.getByTestId("link-status-region")).toContainText("broka.co.ke/store/taken-shop-shop is available", { timeout: 10_000 });

    await nextStep(page); // category
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "category");
    // Excluded categories are not offered.
    await expect(page.getByTestId("store-category-chip-Property")).toHaveCount(0);
    await expect(page.getByTestId("store-category-chip-Wholesale and General")).toHaveCount(0);
    await expect(page.getByTestId("store-category-chip-Electronics")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("store-category-chip-Fashion").click();
    await expect(page.getByTestId("store-category-chip-Fashion")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("store-description-field").fill("Phones, laptops, audio and genuine accessories.");
    await nextStep(page); // location

    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "location");
    await page.getByTestId("county-picker").click();
    await page.getByTestId("list-picker-modal").getByRole("option", { name: "Nairobi", exact: true }).click();
    await page.getByTestId("area-picker").click();
    await page.getByTestId("list-picker-modal").getByRole("option", { name: "Westlands", exact: true }).click();
    await page.getByTestId("landmark-field").fill("Moi Avenue, Imenti House");

    await page.getByTestId("store-pin-use-location").click();
    await expect(page.getByTestId("store-pin-card")).toContainText("Pin set - buyers nearby will find this shop");
    await page.getByTestId("store-pin-remove").click();
    await expect(page.getByTestId("store-pin-card")).toContainText("No pin yet - Near you will guess from your area");
    await expectAxeClean(page, "location-step");
    await nextStep(page); // hours

    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "hours");
    await expect(page.getByTestId("hours-empty-card")).toBeVisible();
    await expect(page.getByTestId("store-next")).toContainText("Skip for now");
    await page.getByTestId("hours-use-typical").click();
    await expect(page.getByTestId("store-next")).toContainText("Continue");
    await expect(page.getByTestId("hours-mon")).toContainText("08:00 – 18:00");

    // Day menu -> Closed all day.
    await page.getByRole("button", { name: "Change Monday" }).click();
    await page.getByRole("menuitem", { name: "Closed all day" }).click();
    await expect(page.getByTestId("hours-mon")).toContainText("Closed");

    // Custom times modal same-time validation then valid times.
    await page.getByRole("button", { name: "Change Tuesday" }).click();
    await page.getByRole("menuitem", { name: "Set opening and closing times" }).click();
    await expect(page.getByTestId("hours-time-modal")).toBeVisible();
    await page.getByTestId("hours-open-input").fill("09:00");
    await page.getByTestId("hours-close-input").fill("09:00");
    await page.getByTestId("hours-save-times").click();
    await expect(page.getByTestId("hours-time-modal").getByRole("alert")).toContainText("Opening and closing times cannot be the same.");
    await page.getByTestId("hours-close-input").fill("17:30");
    await page.getByTestId("hours-save-times").click();
    await expect(page.getByTestId("hours-tue")).toContainText("09:00 – 17:30");

    // Open 24 hours via day menu then clear all hours and restore typical.
    await page.getByRole("button", { name: "Change Sunday" }).click();
    await page.getByRole("menuitem", { name: "Open 24 hours" }).click();
    await expect(page.getByTestId("hours-sun")).toContainText("Open 24 hours");
    await page.getByTestId("hours-clear").click();
    await expect(page.getByTestId("hours-empty-card")).toBeVisible();
    await page.getByTestId("hours-use-typical").click();
    await nextStep(page); // coverage

    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "coverage");
    await page.getByTestId("coverage-nairobi").click();
    await page.getByTestId("coverage-kiambu").click();
    await expect(page.getByTestId("coverage-kiambu")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("coverage-nationwide").click();
    await expect(page.getByTestId("coverage-nationwide")).toHaveAttribute("aria-checked", "true");
    await page.getByTestId("coverage-nationwide").click();
    await page.getByTestId("coverage-nairobi").click();
    await page.getByTestId("coverage-kiambu").click();
    await page.getByTestId("delivery-note-field").fill("Same-day delivery in Nairobi.");
    await nextStep(page); // logo

    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "logo");
    await expect(page.getByTestId("store-next")).toContainText("Skip for now");
    await page.getByTestId("add-logo").click();
    await expect(page.getByTestId("store-photo-source-sheet")).toBeVisible();
    await expectAxeClean(page, "photo-source-sheet");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("store-photo-source-sheet")).toHaveCount(0);

    await page.getByTestId("logo-file-input").setInputFiles({
      name: "logo.jpg",
      mimeType: "image/jpeg",
      buffer: await makeJpeg(page, "#6d28d9"),
    });
    await expect(page.getByTestId("store-logo-tile")).toHaveAttribute("data-upload-status", "done");
    await expect(page.getByTestId("store-next")).toContainText("Continue");
    await nextStep(page); // photos

    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "photos");
    await nextStep(page); // physical requires >=1 photo
    await expect(page.getByTestId("store-error")).toHaveText("Add at least one photo of your shop.");

    await page.getByTestId("cover-file-input").setInputFiles({
      name: "cover.jpg",
      mimeType: "image/jpeg",
      buffer: await makeJpeg(page, "#0ea5e9"),
    });
    await expect(page.getByTestId("store-cover-tile")).toHaveAttribute("data-upload-status", "done");
    await page.getByTestId("photo-file-input").setInputFiles([
      { name: "shop-1.jpg", mimeType: "image/jpeg", buffer: await makeJpeg(page, "#c89b3c") },
      { name: "shop-2.jpg", mimeType: "image/jpeg", buffer: await makeJpeg(page, "#10b981") },
    ]);
    await expect(page.getByTestId("store-photo-1")).toHaveAttribute("data-upload-status", "done");
    await expect(page.getByText("Shop photos (2 of 6)")).toBeVisible();

    // Remove photo 1 then re-add one so we test remove too.
    await page.getByTestId("store-photo-1").getByRole("button", { name: "Remove image" }).click();
    await expect(page.getByText("Shop photos (1 of 6)")).toBeVisible();
    await page.getByTestId("photo-file-input").setInputFiles({
      name: "shop-3.jpg",
      mimeType: "image/jpeg",
      buffer: await makeJpeg(page, "#ec4899"),
    });
    await expect(page.getByTestId("store-photo-1")).toHaveAttribute("data-upload-status", "done");
    await nextStep(page); // email

    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "email");
    await page.getByTestId("public-phone-field").fill("123");
    await expect(page.getByTestId("public-phone-error")).toBeVisible();
    await nextStep(page);
    await expect(page.getByTestId("store-error")).toContainText("Enter a phone number with 9 to 15 digits");
    await page.getByTestId("public-phone-field").fill("+254 700 123 456");
    await expect(page.getByTestId("public-phone-error")).toHaveCount(0);

    // WhatsApp chip and custom normalization.
    await page.getByTestId("whatsapp-use-public-phone").click();
    await expect(page.getByTestId("whatsapp-phone-field")).toHaveValue("+254700123456");
    await page.getByTestId("whatsapp-phone-field").fill("0712 345 678");
    await expect(page.getByTestId("whatsapp-phone-error")).toHaveCount(0);

    // Custom business email OTP flow: wrong code then right code auto-verify.
    await page.getByTestId("business-email-field").fill("orders@clanix.co.ke");
    await page.getByTestId("send-email-code").click();
    await expect(page.getByTestId("debug-email-code")).toContainText("246810");
    await page.getByTestId("email-code-cell-0").fill("111111");
    await expect(page.getByTestId("store-error")).toContainText("Incorrect or expired verification code.");
    await page.getByTestId("email-code-cell-0").fill("246810");
    await expect(page.getByTestId("email-verified")).toBeVisible();
    await nextStep(page); // review

    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "review");
    await expect(page.getByTestId("review-row-store-type")).toContainText("Physical store");
    await expect(page.getByTestId("review-row-name")).toContainText("Clanix Electronics");
    await expect(page.getByTestId("review-row-link")).toContainText("broka.co.ke/store/taken-shop-shop");
    await expect(page.getByTestId("review-row-link")).toContainText("Can't be changed after opening");
    await expect(page.getByTestId("review-row-categories")).toContainText("Electronics, Fashion");
    await expect(page.getByTestId("review-row-location")).toContainText("Moi Avenue, Imenti House, Westlands, Nairobi");
    await expect(page.getByTestId("review-row-opening-hours")).toContainText("Mon 08:00 – 18:00");
    await expect(page.getByTestId("review-row-delivery")).toContainText("Nairobi, Kiambu · Same-day delivery in Nairobi.");
    await expect(page.getByTestId("review-row-images")).toContainText("Logo, cover photo, 2 shop photos");
    await expect(page.getByTestId("review-row-business-email")).toContainText("orders@clanix.co.ke (verified)");
    await expect(page.getByTestId("review-row-public-phone")).toContainText("+254700123456");
    await expect(page.getByTestId("review-row-whatsapp")).toContainText("+254712345678");

    // Review Edit navigation: jump to Name and walk forward again.
    await page.getByRole("button", { name: "Edit Name" }).click();
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "name");
    await advanceTo(page, "review");
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "review");
    await expectAxeClean(page, "store-review");

    await page.getByTestId("store-next").click(); // Open my store

    await expect(page.getByTestId("store-launched")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Clanix Electronics is open!" })).toBeVisible();
    await expect(page.getByTestId("store-qr-code").locator("svg")).toBeVisible();
    await expect(page.getByTestId("store-add-first-product")).toHaveAttribute("href", /\/sell\/listing\?store=store-1/);
    // The store dashboard lives in the app, so the launched view previews it.
    await expect(page.getByTestId("store-launched").getByTestId("app-promo-store-dashboard")).toBeVisible();
    await expect(page.getByTestId("store-launched").getByTestId("app-promo-cta-store-dashboard")).toHaveAttribute(
      "href",
      "/download?feature=store-dashboard#store-dashboard",
    );

    await page.getByRole("button", { name: "Copy link" }).click();
    await expect(page.getByTestId("store-toast")).toHaveText("Store link copied");
    await page.getByRole("button", { name: "Share on Instagram" }).click();
    await expect(page.getByTestId("store-toast")).toContainText("Instagram");
    await page.getByRole("button", { name: "QR code" }).click();
    await expect(page.getByTestId("store-qr-dialog")).toBeVisible();
    await page.getByTestId("store-qr-dialog").getByRole("button", { name: "Done" }).click();
    await expectAxeClean(page, "store-launched");

    const st = await mockState(request);
    expect(st.createPayloads).toHaveLength(1);
    const body = st.createPayloads[0]!;
    expect(body).toMatchObject({
      name: "Clanix Electronics",
      slug: "taken-shop-shop",
      category: "Electronics",
      categories: ["Electronics", "Fashion"],
      description: "Phones, laptops, audio and genuine accessories.",
      county: "Nairobi",
      subcounty: "Westlands",
      location_description: "Moi Avenue, Imenti House",
      store_type: "physical",
      service_areas: ["Nairobi", "Kiambu"],
      delivery_note: "Same-day delivery in Nairobi.",
      business_email: "orders@clanix.co.ke",
      business_email_token: "email-token-123",
      public_phone: "+254700123456",
      whatsapp_phone: "+254712345678",
    });
    expect((body.opening_hours as Record<string, unknown>).mon).toEqual({ open: "08:00", close: "18:00" });
    expect(body.photo_ids).toHaveLength(2);
    expect(typeof body.logo_id).toBe("string");
    expect(typeof body.cover_id).toBe("string");
    const purposes = st.mediaUploads.map((m) => m.purpose);
    expect(purposes).toContain("store_logo");
    expect(purposes).toContain("store_cover");
    expect(purposes).toContain("store_photo");

    const shareChannels = st.shareEvents.map((s) => s.channel);
    expect(shareChannels).toEqual(expect.arrayContaining(["copy", "instagram", "qr"]));
    expect(st.shareEvents.every((s) => s.surface === "web")).toBe(true);

    // Go to My Store -> overview shown; draft discarded; existing store at /store-setup redirects.
    await page.getByTestId("store-go-to-manage").click();
    await expect(page).toHaveURL(/\/store-manage$/);
    await expect(page.getByTestId("my-store-hub")).toBeVisible();
    await expect(page.getByTestId("my-store-overview")).toContainText("Clanix Electronics");
    await expect(page.getByTestId("my-store-hub").getByTestId("app-promo-store-dashboard")).toBeVisible();
    await page.goto("/store-setup");
    await expect(page).toHaveURL(/\/store-manage$/);
    await expect(page.getByTestId("my-store-hub")).toBeVisible();
  });

  test("virtual store uses 9 dot steps, skips location/hours and allows zero photos", async ({ page, context, request }) => {
    await resetMock(request, { storeOffer: null });
    await signIn(context);
    await page.goto("/store-setup");
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "type");

    await page.getByTestId("store-type-virtual").click();
    await nextStep(page);
    await expect(page.getByTestId("store-wizard-dots")).toHaveAttribute("aria-valuemax", "9");
    await expect(page.getByTestId("store-wizard-bar")).toHaveCount(0);

    await advanceTo(page, "coverage");
    // Coverage directly follows category on virtual stores (never location/hours).
    await expect(page.getByTestId("store-wizard-dots")).toHaveAttribute("aria-valuenow", "5");
    await nextStep(page); // logo (skip)
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "logo");
    await nextStep(page); // photos (optional on virtual)
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "photos");
    await nextStep(page); // 0 photos allowed
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "email");
    await expect(page.getByTestId("store-next")).toContainText("Skip");
    await nextStep(page); // review

    await expect(page.getByTestId("review-row-location")).toContainText("Online store - no shop address");
    await expect(page.getByTestId("review-row-opening-hours")).toHaveCount(0);
    await expect(page.getByTestId("review-row-business-email")).toContainText("None");
    await expect(page.getByTestId("review-row-public-phone")).toContainText("Hidden (not shown to buyers)");

    await page.getByTestId("store-next").click();
    await expect(page.getByTestId("store-launched")).toBeVisible();

    const st = await mockState(request);
    const body = st.createPayloads[0]!;
    expect(body.store_type).toBe("virtual");
    expect("opening_hours" in body).toBe(false);
    expect("business_email" in body).toBe(false);
    expect("public_phone" in body).toBe(false);
    expect("whatsapp_phone" in body).toBe(false);
    expect(body.photo_ids).toEqual([]);
  });

  test("draft persistence across reload and Continue setting up CTA", async ({ page, context, request }) => {
    await resetMock(request, { storeOffer: null });
    await signIn(context);
    await page.goto("/store-setup");
    await advanceTo(page, "name");
    await page.getByTestId("store-name-field").fill("Savanna Crafts");
    await nextStep(page); // link
    await expect(page.getByTestId("store-link-field")).toHaveValue("savanna-crafts");

    await advanceTo(page, "logo");
    await page.getByTestId("logo-file-input").setInputFiles({
      name: "draft-logo.jpg",
      mimeType: "image/jpeg",
      buffer: await makeJpeg(page, "#f59e0b"),
    });
    await expect(page.getByTestId("store-logo-tile")).toHaveAttribute("data-upload-status", "done");
    await page.waitForTimeout(500); // allow 300ms debounced draft write

    // My Store no-store CTA reflects draft.
    await page.goto("/store-manage");
    await expect(page.getByTestId("open-store-setup")).toHaveText("Continue setting up");
    await page.getByTestId("open-store-setup").click();

    // Draft restores name, link and uploaded logo asset id without re-upload.
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "type");
    await advanceTo(page, "name");
    await expect(page.getByTestId("store-name-field")).toHaveValue("Savanna Crafts");
    await advanceTo(page, "logo");
    await expect(page.getByTestId("store-logo-tile")).toHaveAttribute("data-upload-status", "done");
    const before = await mockState(request);
    await nextStep(page); // photos
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "photos");
    await advanceTo(page, "review"); // uploads 1 shop photo on physical photos step
    await nextStep(page); // launch
    await expect(page.getByTestId("store-launched")).toBeVisible({ timeout: 20_000 });
    const st = await mockState(request);
    const body = st.createPayloads[0]!;
    expect(body.name).toBe("Savanna Crafts");
    expect(body.slug).toBe("savanna-crafts");
    expect(typeof body.logo_id).toBe("string");
    expect(st.mediaUploads.filter((m) => m.purpose === "store_logo")).toHaveLength(before.mediaUploads.filter((m) => m.purpose === "store_logo").length);
  });

  test("launch error mapping routes to the right step or business gate", async ({ page, context, request }) => {
    await resetMock(request, { storeOffer: null });
    await signIn(context);

    // 409 link collision on create jumps to link step with message.
    await configMock(request, { createFailure: { status: 409, detail: "That store link is already taken. Choose another." } });
    await page.goto("/store-setup");
    await page.getByTestId("store-type-virtual").click();
    await advanceTo(page, "review");
    await nextStep(page);
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "link");
    await expect(page.getByTestId("store-error")).toContainText("That store link is already taken.");

    // 403 server refusal opens the business gate.
    await configMock(request, { createFailure: { status: 403, detail: "Set up your business first." } });
    await page.goto("/store-setup");
    await advanceTo(page, "review");
    await nextStep(page);
    await expect(page.getByTestId("store-needs-business")).toBeVisible();
  });

  test("store billing enabled: plan sizing, M-Pesa checkout and celebration; unpaid path shows plan card", async ({ page, context, request }) => {
    await resetMock(request, {
      storeOffer: null,
      storeBillingEnabled: true,
      createBillingUnpaid: true,
      paidAfterPolls: 1,
    });
    await signIn(context);
    await page.goto("/store-setup?pollMs=150");
    await page.getByTestId("store-type-virtual").click();
    await advanceTo(page, "review");
    await nextStep(page);

    // Unpaid billing opens StoreBillingFlow instead of celebration.
    await expect(page.getByTestId("store-billing-screen")).toBeVisible();
    await expect(page.getByTestId("store-billing-status")).toContainText("Your store is offline");
    await page.getByTestId("store-billing-size-50").click();
    await expect(page.getByTestId("store-billing-plan")).toContainText("50 listings");
    await page.getByTestId("store-billing-months-4").click();
    await expectAxeClean(page, "store-billing-plan");

    await page.getByTestId("store-billing-continue").click();
    await page.getByTestId("method-mpesa").click();
    await page.getByTestId("mpesa-phone").fill("0712 345 678");
    await page.getByTestId("mpesa-pay").click();
    await expect(page.getByTestId("checkout-waiting")).toBeVisible();
    await expect(page.getByTestId("checkout-paid")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("checkout-paid")).toContainText("Plan paid - your store is on");
    await page.getByTestId("checkout-done").click();
    await expect(page.getByTestId("store-launched")).toBeVisible();

    const st = await mockState(request);
    expect(st.billingPayCount).toBe(1);
    expect(st.billingPayHeaders[0]).toBeTruthy();

    // Unpaid close from My Store plan card -> billing screen -> close -> Pay now again.
    await page.getByTestId("store-go-to-manage").click();
    await expect(page.getByTestId("my-store-hub")).toBeVisible();
  });

  test("leaving billing unpaid lands on My Store with offline plan card and Pay now", async ({ page, context, request }) => {
    await resetMock(request, {
      storeOffer: null,
      storeBillingEnabled: true,
      createBillingUnpaid: true,
    });
    await signIn(context);
    await page.goto("/store-setup");
    await page.getByTestId("store-type-virtual").click();
    await advanceTo(page, "review");
    await nextStep(page);

    await expect(page.getByTestId("store-billing-screen")).toBeVisible();
    // Top-left close button on billing screen calls onClose(false).
    await page.getByTestId("store-billing-screen").getByRole("button", { name: "Back" }).click();
    await expect(page).toHaveURL(/\/store-manage$/);
    await expect(page.getByTestId("store-plan-card")).toBeVisible();
    await expect(page.getByTestId("store-plan-action")).toHaveText("Pay now");
  });

  test("My Store settings edits PATCH exact payloads, email phone clearing and delete store", async ({ page, context, request }) => {
    await resetMock(request);
    const seedStore = {
      id: "store-seed-1",
      name: "Clanix Electronics",
      slug: "clanix-electronics",
      url: "https://broka.co.ke/store/clanix-electronics",
      category: "Electronics",
      categories: ["Electronics"],
      description: "Phones and accessories.",
      county: "Nairobi",
      subcounty: "Westlands",
      location_description: "Moi Avenue",
      store_type: "physical",
      service_areas: ["Nairobi"],
      delivery_note: "Same day",
      business_email: "sales@clanix.co.ke",
      business_email_verified: true,
      public_phone: "+254700123456",
      whatsapp_phone: "+254700123456",
      photo_images: [{ id: "p1", thumb: "https://example.invalid/p1.jpg", medium: "https://example.invalid/p1.jpg", large: "https://example.invalid/p1.jpg" }],
      photos: ["https://example.invalid/p1.jpg"],
      listing_count: 12,
      is_active: true,
      billing: { active: false, plan_id: null, listings: null, monthly_price: null, paid_until: null, setup_fee_paid: false },
    };
    await configMock(request, { store: seedStore });
    await signIn(context);

    // Visiting /create-store alias redirects an existing store owner to /store-manage.
    await page.goto("/create-store");
    await expect(page).toHaveURL(/\/store-manage$/);
    await expect(page.getByTestId("my-store-hub")).toBeVisible();
    await expectAxeClean(page, "my-store-hub");

    // Edit store name.
    await page.getByTestId("settings-row-name").click();
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "edit-name");
    await page.getByTestId("store-name-field").fill("Clanix Electronics Kenya");
    await page.getByTestId("store-save-section").click();
    await expect(page.getByTestId("store-toast")).toHaveText("Saved");
    await expect(page.getByTestId("my-store-overview")).toContainText("Clanix Electronics Kenya");

    // Edit public phone cleared -> PATCH sends public_phone: null (and whatsapp_phone null).
    await page.getByTestId("settings-row-phone").click();
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "edit-email");
    await page.getByTestId("public-phone-field").fill("");
    await page.getByTestId("whatsapp-phone-field").fill("");
    await page.getByTestId("store-save-section").click();
    await expect(page.getByTestId("store-toast")).toHaveText("Saved");

    const st = await mockState(request);
    expect(st.patchPayloads[0]).toEqual({ name: "Clanix Electronics Kenya" });
    expect(st.patchPayloads[1]).toMatchObject({ public_phone: null, whatsapp_phone: null });

    // Delete store returns to no-store view.
    await page.getByTestId("delete-store-row").click();
    await expect(page.getByTestId("delete-store-dialog")).toBeVisible();
    await page.getByTestId("confirm-delete-store").click();
    await expect(page.getByTestId("my-store-no-store")).toBeVisible();
  });

  test("launch offer banner on step 0, state line and free label on review", async ({ page, context, request }) => {
    await resetMock(request, {
      storeOffer: {
        limit: 10,
        claimed: 4,
        remaining: 6,
        free_days: 60,
        already_claimed: false,
        eligible: true,
        enabled: true,
      },
    });
    await signIn(context);
    await page.goto("/store-explainer");
    await expect(page.getByTestId("store-explainer")).toContainText("FREE TO START");
    await expect(page.getByTestId("store-explainer-cta-note")).toHaveText("Free to start · takes a few minutes");
    await expect(page.getByTestId("launch-offer-store")).toContainText("Open your online store free");

    await page.goto("/store-setup");
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "type");
    await expect(page.getByTestId("launch-offer-store")).toContainText("6 left");

    await page.getByTestId("store-type-virtual").click();
    await advanceTo(page, "review");
    await expect(page.getByTestId("offer-state-line")).toContainText("First 10 online stores free — only 6 left.");
    await expect(page.getByTestId("store-next")).toContainText("Open my store — free");
  });

  test("screenshot parity with Flutter reference goldens at 390x1400", async ({ page, context, request }) => {
    test.setTimeout(300_000);
    fs.mkdirSync(SHOT_DIR, { recursive: true });

    const hideChrome = async () => {
      await page.addStyleTag({
        content: `
          header.hdr, footer, .site-footer { display: none !important; }
          body::after { display: none !important; }
          .ss-page { position: fixed !important; inset: 0 !important; z-index: 9999 !important; overflow-y: auto !important; padding-top: 0 !important; min-height: 100vh !important; background: #03040A !important; }
          .ss-frame { min-height: 100vh !important; }
          *, *::before, *::after { animation-duration: 0s !important; transition-duration: 0s !important; }
        `,
      });
    };
    const snap = async (filename: string) => {
      await hideChrome();
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(SHOT_DIR, filename), fullPage: false, type: "png" });
    };
    // Viewport 390x1400 with DPR 2 -> 780x2800 like Flutter reference goldens.
    await page.setViewportSize({ width: 390, height: 1400 });

    const freshSetup = async (target?: string) => {
      await resetMock(request, { storeOffer: null });
      await clearStoreDrafts(page);
      await page.goto("/store-setup");
      await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "type", { timeout: 20_000 });
      if (target) await advanceTo(page, target);
    };

    // 01 explainer
    await resetMock(request, { storeOffer: null });
    await page.goto("/store-explainer");
    await expect(page.getByTestId("store-explainer")).toBeVisible();
    await snap("01-store-explainer.png");

    // 02 my store no store
    await signIn(context);
    await page.goto("/store-manage");
    await expect(page.getByTestId("my-store-no-store")).toBeVisible();
    await snap("02-my-store-no-store.png");

    // 03 needs business (buyer)
    await resetMock(request, {
      storeOffer: null,
      user: { name: "Mary", account_type: "buyer", seller_tier: null, business_name: null, business_category: null, business_location: null, email: "mary@example.com", email_verified: false },
    });
    await page.goto("/store-setup");
    await expect(page.getByTestId("store-needs-business")).toBeVisible();
    await snap("03-store-setup-needs-business.png");

    // 04 business setup name
    await page.getByTestId("setup-my-business").click();
    await expect(page.getByTestId("business-step-name")).toBeVisible();
    await snap("04-business-setup-name.png");

    // 05 business setup preview
    await page.getByTestId("business-name-field").fill("Clanix Electronics");
    await nextStep(page);
    await nextStep(page); // category default Electronics
    await page.getByTestId("business-location-field").fill("Luthuli Avenue, Nairobi");
    await nextStep(page);
    await page.getByTestId("business-description-field").fill("Phones, laptops and genuine accessories in Nairobi.");
    await nextStep(page);
    await expect(page.getByTestId("business-step-preview")).toBeVisible();
    await snap("05-business-setup-preview.png");

    // 06 type, 07 name, 08 link, 08b link taken
    await freshSetup();
    await snap("06-store-setup-type.png");

    await nextStep(page);
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "name");
    await snap("07-store-setup-name.png");

    await nextStep(page);
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "link");
    await expect(page.getByTestId("link-status-region")).toContainText("is available");
    await snap("08-store-setup-link.png");

    await page.getByTestId("store-link-field").fill("taken-shop");
    await expect(page.getByTestId("link-status-region")).toContainText("That store link is already taken.");
    await snap("08b-store-setup-link-taken.png");

    await freshSetup("category");
    await snap("09-store-setup-category.png");

    await freshSetup("location");
    await page.getByTestId("county-picker").click();
    await page.getByTestId("list-picker-modal").getByRole("option", { name: "Nairobi", exact: true }).click();
    await page.getByTestId("area-picker").click();
    await page.getByTestId("list-picker-modal").getByRole("option", { name: "Westlands", exact: true }).click();
    await page.getByTestId("landmark-field").fill("Moi Avenue, Imenti House");
    await snap("10-store-setup-location.png");

    await freshSetup("hours");
    await snap("11-store-setup-hours-empty.png");

    await page.getByTestId("hours-use-typical").click();
    await snap("11b-store-setup-hours-set.png");

    await freshSetup("coverage");
    await snap("12-store-setup-coverage.png");

    await freshSetup("logo");
    await snap("13-store-setup-logo.png");

    // 14 photos empty (navigate without auto-uploading on target photos)
    await freshSetup("coverage");
    await nextStep(page); // logo
    await nextStep(page); // photos with 0 photos
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "photos");
    await snap("14-store-setup-photos-empty.png");

    await page.getByTestId("cover-file-input").setInputFiles({
      name: "cover.jpg", mimeType: "image/jpeg", buffer: await makeJpeg(page, "#0ea5e9"),
    });
    await page.getByTestId("photo-file-input").setInputFiles([
      { name: "s1.jpg", mimeType: "image/jpeg", buffer: await makeJpeg(page, "#c89b3c") },
      { name: "s2.jpg", mimeType: "image/jpeg", buffer: await makeJpeg(page, "#6366f1") },
    ]);
    await expect(page.getByTestId("store-photo-1")).toHaveAttribute("data-upload-status", "done");
    await snap("14b-store-setup-photos-filled.png");

    await freshSetup("email");
    await snap("15-store-setup-email.png");

    // 16 review physical — fill rich details then advance to review.
    await freshSetup();
    await advanceTo(page, "category");
    await page.getByTestId("store-description-field").fill("Phones, laptops, audio and genuine accessories.");
    await nextStep(page); // location
    await page.getByTestId("county-picker").click();
    await page.getByTestId("list-picker-modal").getByRole("option", { name: "Nairobi", exact: true }).click();
    await page.getByTestId("area-picker").click();
    await page.getByTestId("list-picker-modal").getByRole("option", { name: "Westlands", exact: true }).click();
    await page.getByTestId("landmark-field").fill("Moi Avenue, Imenti House");
    await nextStep(page); // hours
    await page.getByTestId("hours-use-typical").click();
    await nextStep(page); // coverage
    await page.getByTestId("coverage-nairobi").click();
    await page.getByTestId("coverage-kiambu").click();
    await page.getByTestId("delivery-note-field").fill("Same-day delivery in Nairobi.");
    await nextStep(page); // logo
    await page.getByTestId("logo-file-input").setInputFiles({
      name: "logo.jpg", mimeType: "image/jpeg", buffer: await makeJpeg(page, "#6d28d9"),
    });
    await expect(page.getByTestId("store-logo-tile")).toHaveAttribute("data-upload-status", "done");
    await nextStep(page); // photos
    await page.getByTestId("cover-file-input").setInputFiles({
      name: "cover.jpg", mimeType: "image/jpeg", buffer: await makeJpeg(page, "#0ea5e9"),
    });
    await page.getByTestId("photo-file-input").setInputFiles([
      { name: "s1.jpg", mimeType: "image/jpeg", buffer: await makeJpeg(page, "#c89b3c") },
      { name: "s2.jpg", mimeType: "image/jpeg", buffer: await makeJpeg(page, "#6366f1") },
    ]);
    await expect(page.getByTestId("store-photo-1")).toHaveAttribute("data-upload-status", "done");
    await nextStep(page); // email
    await page.getByTestId("public-phone-field").fill("+254 700 123 456");
    await page.getByTestId("whatsapp-phone-field").fill("0712 345 678");
    await nextStep(page); // review
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "review");
    await snap("16-store-setup-review.png");

    // 17 review virtual
    await freshSetup();
    await page.getByTestId("store-type-virtual").click();
    await advanceTo(page, "category");
    await page.getByTestId("store-description-field").fill("Online electronics shop delivering countrywide.");
    await nextStep(page); // coverage
    await page.getByTestId("coverage-nationwide").click();
    await page.getByTestId("delivery-note-field").fill("Countrywide courier delivery in 1-3 days.");
    await nextStep(page); // logo
    await nextStep(page); // photos
    await nextStep(page); // email
    await nextStep(page); // review
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "review");
    await snap("17-store-setup-review-virtual.png");

    // 18 billing
    await resetMock(request, { storeOffer: null, storeBillingEnabled: true });
    const st = await mockState(request);
    void st;
    const seedBillingStore = {
      id: "store-1",
      name: "Clanix Electronics",
      slug: "clanix-electronics",
      url: "https://broka.co.ke/store/clanix-electronics",
      category: "Electronics",
      categories: ["Electronics"],
      store_type: "physical",
      county: "Nairobi",
      subcounty: "Westlands",
      listing_count: 0,
      is_active: false,
      billing: { active: false, plan_id: null, listings: null, monthly_price: null, paid_until: null, setup_fee_paid: false },
    };
    await configMock(request, { store: seedBillingStore });
    await page.goto("/store-manage");
    await expect(page.getByTestId("store-plan-action")).toBeVisible();
    await page.getByTestId("store-plan-action").click();
    await expect(page.getByTestId("store-billing-screen")).toBeVisible();
    await expect(page.getByTestId("store-billing-plan")).toBeVisible();
    await snap("18-store-billing.png");

    // 19 launched — quick virtual launch with name Clanix Electronics and clean slug.
    await resetMock(request, { storeOffer: null });
    await clearStoreDrafts(page);
    await page.goto("/store-setup");
    await expect(page.getByTestId("store-wizard-frame")).toHaveAttribute("data-step", "type");
    await page.getByTestId("store-type-virtual").click();
    await advanceTo(page, "review");
    await page.getByTestId("store-next").click();
    await expect(page.getByTestId("store-launched")).toBeVisible();
    await snap("19-store-launched.png");

    expect(fs.readdirSync(SHOT_DIR).filter((f) => f.endsWith(".png")).length).toBe(22);
  });
});
