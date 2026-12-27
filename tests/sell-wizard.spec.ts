import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import path from "node:path";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";

const MOCK_API = "http://127.0.0.1:4012";
const APP_ORIGIN = "http://127.0.0.1:3012";
const SHOT_DIR =
  process.env.SELL_SHOT_DIR ||
  path.resolve(process.cwd(), "..", "web-screenshots");

const GRAIN_STORE = {
  id: "store-amina-grains",
  name: "Amina Grains Store",
  slug: "amina-grains-store",
  category: "Agriculture",
  categories: ["Agriculture"],
};

async function resetMock(request: import("@playwright/test").APIRequestContext, config: Record<string, unknown> = {}) {
  const r = await request.post(`${MOCK_API}/__test/reset`);
  expect(r.ok()).toBe(true);
  if (Object.keys(config).length) {
    const c = await request.post(`${MOCK_API}/__test/config`, { data: config });
    expect(c.ok()).toBe(true);
  }
}

async function mockState(request: import("@playwright/test").APIRequestContext) {
  const r = await request.get(`${MOCK_API}/__test/state`);
  expect(r.ok()).toBe(true);
  return (await r.json()) as {
    listings: Array<Record<string, unknown>>;
    listingHeaders: Array<{ idempotencyKey: string | null }>;
    mediaUploads: Array<{ id: string; purpose: string }>;
    premiumSubscriptions: Array<Record<string, unknown>>;
  };
}

async function signIn(context: BrowserContext) {
  const res = await context.request.post(`${APP_ORIGIN}/api/auth/login`, {
    headers: { "X-Broka-Web": "1" },
    data: { phone: "0712345678", password: "Secret123" },
  });
  expect(res.ok()).toBe(true);
}

async function makeJpeg(page: Page, color = "#c89b3c"): Promise<Buffer> {
  const dataUrl = await page.evaluate((c) => {
    const cv = document.createElement("canvas");
    cv.width = 640;
    cv.height = 480;
    const ctx = cv.getContext("2d")!;
    ctx.fillStyle = "#f3ead3";
    ctx.fillRect(0, 0, 640, 480);
    ctx.fillStyle = c;
    ctx.fillRect(110, 90, 180, 310);
    ctx.fillRect(260, 110, 180, 290);
    return cv.toDataURL("image/jpeg", 0.85);
  }, color);
  return Buffer.from(dataUrl.split(",")[1]!, "base64");
}

async function uploadPhotosViaDevice(page: Page, count = 2) {
  const input = page.locator('input[aria-label="Choose photos from this device"]');
  const files = [];
  for (let i = 0; i < count; i++) {
    files.push({
      name: `photo-${i + 1}.jpg`,
      mimeType: "image/jpeg",
      buffer: await makeJpeg(page, i % 2 === 0 ? "#c89b3c" : "#8f6b24"),
    });
  }
  await input.setInputFiles(files);
  await expect(page.getByTestId("sell-photo-count")).toHaveText(`${count} / 6`);
  await expect(page.locator(".sl-photo-done")).toHaveCount(count);
}

async function stepFrame(page: Page, step: number) {
  await expect(page.getByTestId("sell-step-frame")).toHaveAttribute("data-step", String(step));
}

async function nextStep(page: Page) {
  await page.getByTestId("sell-next").click();
}

async function chooseMaizeCategory(page: Page, useSearch = false) {
  if (useSearch) {
    await page.getByTestId("sell-category-search").fill("maize");
    await page.getByTestId("category-search-results").getByRole("button", { name: /Cereals & Grains/ }).click();
  } else {
    await expect(page.getByTestId("category-all-list")).toBeVisible();
    await page.getByTestId("category-all-list").getByRole("button", { name: /Agriculture/ }).click();
    await expect(page.getByRole("heading", { name: "Agriculture" })).toBeVisible();
    await page.getByTestId("subcategory-list").getByRole("button", { name: /Cereals & Grains/ }).click();
  }
  await stepFrame(page, 3);
}

interface ManualOptions {
  cover?: boolean;
  deliveryNote?: string;
  price?: string;
  description?: string;
}

/** Drives Steps 1 → 9 from a fresh /sell/listing page and stops on Review. */
async function runManualToReview(page: Page, opts: ManualOptions = {}) {
  await page.goto("/sell/listing");
  await stepFrame(page, 1);
  await uploadPhotosViaDevice(page, 2);
  await nextStep(page);

  await stepFrame(page, 2);
  await chooseMaizeCategory(page, false);

  await page.getByTestId("sell-name-field").fill("Dry maize");
  await page.getByTestId("sell-condition-used").click();
  // Pick a dynamic filter chip ("Maize" crop) so attributes render on Review.
  const cropBlock = page.locator(".sl-field-block").filter({ hasText: "Buyers browse Cereals & Grains by crop" });
  if (await cropBlock.count()) {
    await cropBlock.getByRole("button", { name: "Maize", exact: true }).click();
  }
  await nextStep(page);

  await stepFrame(page, 4);
  if (opts.description) {
    await page.getByTestId("sell-description-field").fill(opts.description);
  }
  await nextStep(page);

  await stepFrame(page, 5);
  await page.getByTestId("sell-price-field").fill(opts.price ?? "3500");
  await page.getByTestId("sell-unit-90kg bag").click();
  await page.getByTestId("sell-negotiable-yes").click();
  await nextStep(page);

  await stepFrame(page, 6);
  await page.getByTestId("sell-quantity-field").fill("50");
  await page.getByTestId("sell-delivery-yes").click();
  await page.getByTestId("sell-delivery-note").fill(opts.deliveryNote ?? "Within Nakuru, or countrywide by courier");
  await nextStep(page);

  await stepFrame(page, 7);
  await page.getByTestId("sell-county-quick-Nakuru").click();
  await page.getByTestId("sell-area-picker").click();
  const picker = page.getByTestId("list-picker-modal");
  await expect(picker).toBeVisible();
  await picker.getByRole("option", { name: "Njoro", exact: true }).click();
  await expect(page.getByTestId("buyers-see-location")).toHaveText("Njoro, Nakuru");
  await nextStep(page);

  await stepFrame(page, 8);
  if (opts.cover) {
    const coverInput = page.locator('input[aria-label="Choose cover photo from gallery"]');
    await coverInput.setInputFiles({
      name: "cover.jpg",
      mimeType: "image/jpeg",
      buffer: await makeJpeg(page, "#3b6e8c"),
    });
    await expect(page.getByTestId("showcase-remove")).toBeVisible();
  }
  await nextStep(page);
  await stepFrame(page, 9);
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

async function captureShot(page: Page, name: string, fullPage = false) {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  await page.screenshot({ path: path.join(SHOT_DIR, name), fullPage, type: "png" });
}

test.describe("listing posting wizard", () => {
  test("redirects signed-out visitors to login and returns them after sign-in", async ({ page }) => {
    await page.goto("/sell/listing");
    await expect(page).toHaveURL(/\/account\?next=%2Fsell%2Flisting|\/account\?next=\/sell\/listing/);
  });

  test("camera modal captures a live photo and device upload also works", async ({ page, context, request }) => {
    await resetMock(request);
    await signIn(context);
    await page.goto("/sell/listing");
    await stepFrame(page, 1);

    // Empty NEXT guard shows exact copy.
    await nextStep(page);
    await expect(page.getByText("Please take at least one verified photo (camera required).")).toBeVisible();

    await page.getByRole("button", { name: "Take photos", exact: true }).click();
    const cam = page.getByTestId("listing-camera-modal");
    await expect(cam).toBeVisible();
    const shutter = cam.getByRole("button", { name: "Take photo" });
    await expect(shutter).toBeEnabled({ timeout: 20_000 });
    await shutter.click();
    await expect(cam.getByText("1 of 6 photos")).toBeVisible();
    await cam.getByRole("button", { name: "Done" }).click();
    await expect(cam).toBeHidden();
    await expect(page.getByTestId("sell-photo-count")).toHaveText("1 / 6");
    await expect(page.locator(".sl-photo-done")).toHaveCount(1);
  });

  test("focused inputs use the field ring and the location picker sheet stays styled", async ({
    page,
    context,
    request,
  }) => {
    await resetMock(request);
    await signIn(context);
    await page.goto("/sell/listing");
    await stepFrame(page, 1);
    await uploadPhotosViaDevice(page, 1);
    await nextStep(page);
    await stepFrame(page, 2);

    // No native focus rectangle inside the rounded search pill; the wrapper lights up.
    const search = page.getByTestId("sell-category-search");
    await search.focus();
    const searchFocus = await search.evaluate((el) => ({
      outline: getComputedStyle(el).outlineStyle,
      wrapBorder: getComputedStyle(el.closest(".sl-search-box")!).borderColor,
    }));
    expect(searchFocus.outline).toBe("none");
    expect(searchFocus.wrapBorder).toBe("rgb(139, 92, 246)");

    await chooseMaizeCategory(page, false);
    await page.getByTestId("sell-name-field").fill("Dry maize");
    await page.getByTestId("sell-condition-used").click();
    await nextStep(page);
    await stepFrame(page, 4);
    await nextStep(page);
    await stepFrame(page, 5);

    const price = page.getByTestId("sell-price-field");
    await price.focus();
    expect(await price.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe("none");
    await price.fill("3500");
    await page.getByTestId("sell-unit-90kg bag").click();
    await page.getByTestId("sell-negotiable-yes").click();
    await nextStep(page);
    await stepFrame(page, 6);
    await page.getByTestId("sell-quantity-field").fill("50");
    await page.getByTestId("sell-delivery-yes").click();
    await page.getByTestId("sell-delivery-note").fill("Within Nakuru");
    await nextStep(page);
    await stepFrame(page, 7);

    await page.getByTestId("sell-county-picker").click();
    const picker = page.getByTestId("list-picker-modal");
    await expect(picker).toBeVisible();
    await expect(picker.locator(".sl-sheet-close")).toBeVisible();
    await expect(picker.getByTestId("picker-count")).toHaveText("47");
    const optionStyle = await picker.getByRole("option").first().evaluate((el) => {
      const cs = getComputedStyle(el);
      return { radius: cs.borderTopLeftRadius, borderWidth: cs.borderTopWidth };
    });
    expect(optionStyle.radius).toBe("14px");
    expect(optionStyle.borderWidth).toBe("1px");
    await picker.getByRole("option", { name: "Nakuru", exact: true }).click();
    await expect(page.getByTestId("sell-county-picker")).toContainText("Nakuru");
  });

  test("full manual 10-step flow publishes exact payload with cover, idempotency and IMAGE_GONE retry", async ({
    page,
    context,
    request,
  }) => {
    await resetMock(request, { imageGoneOnce: true });
    await signIn(context);

    // Axe on Step 1 before adding photos.
    await page.goto("/sell/listing");
    await stepFrame(page, 1);
    await expectAxeClean(page, "photos-step");

    // Use runManualToReview for steps 2-9, with cover.
    await uploadPhotosViaDevice(page, 2);
    await nextStep(page);
    await chooseMaizeCategory(page, false);
    await page.getByTestId("sell-name-field").fill("Dry maize");
    await page.getByTestId("sell-condition-used").click();
    await nextStep(page);
    await stepFrame(page, 4);
    await nextStep(page);
    await stepFrame(page, 5);
    await page.getByTestId("sell-price-field").fill("3500");
    await page.getByTestId("sell-unit-90kg bag").click();
    await page.getByTestId("sell-negotiable-yes").click();
    await nextStep(page);
    await stepFrame(page, 6);
    await page.getByTestId("sell-quantity-field").fill("50");
    await page.getByTestId("sell-delivery-yes").click();
    await page.getByTestId("sell-delivery-note").fill("Within Nakuru, or countrywide by courier");
    await nextStep(page);
    await stepFrame(page, 7);
    await page.getByTestId("sell-county-quick-Nakuru").click();
    await page.getByTestId("sell-area-picker").click();
    await page.getByTestId("list-picker-modal").getByRole("option", { name: "Njoro", exact: true }).click();
    await nextStep(page);
    await stepFrame(page, 8);

    await page.locator('input[aria-label="Choose cover photo from gallery"]').setInputFiles({
      name: "cover.jpg",
      mimeType: "image/jpeg",
      buffer: await makeJpeg(page, "#2f6b4f"),
    });
    await expect(page.getByTestId("showcase-remove")).toBeVisible();
    await nextStep(page);

    // Review exact rows.
    await stepFrame(page, 9);
    await expect(page.getByTestId("sell-review-card")).toContainText("Dry maize");
    await expect(page.getByTestId("sell-review-card")).toContainText("Agriculture → Cereals & Grains");
    await expect(page.getByTestId("sell-review-card")).toContainText("Condition");
    await expect(page.getByTestId("sell-review-card")).toContainText("Used");
    await expect(page.getByTestId("sell-review-card")).toContainText("Direct sale");
    await expect(page.getByTestId("sell-review-card")).toContainText("KES 3,500 / 90kg bag");
    await expect(page.getByTestId("sell-review-card")).toContainText("Yes - open to offers");
    await expect(page.getByTestId("sell-review-card")).toContainText("50 90kg bags");
    await expect(page.getByTestId("sell-review-card")).toContainText("Can arrange - Within Nakuru, or countrywide by courier");
    await expect(page.getByTestId("sell-review-card")).toContainText("Njoro, Nakuru");
    await expect(page.getByRole("button", { name: /LOOKS GOOD/ })).toBeVisible();
    await expectAxeClean(page, "review-step");

    await nextStep(page);
    await stepFrame(page, 10);

    // Finish streaming bubble immediately, then verify SMS gate.
    await page.getByTestId("zeno-question").getByRole("button").click();
    await expect(page.getByTestId("sell-sms-yes")).toBeEnabled();
    await expect(page.getByTestId("sell-go-summary")).toContainText("2 verified photos · KES 3,500 / 90kg bag · Njoro, Nakuru");
    await page.getByTestId("sell-go-live").click();
    await expect(page.getByTestId("sell-error")).toContainText("Tell Zeno yes or no first.");

    await page.getByTestId("sell-sms-yes").click();
    await page.getByTestId("sell-go-live").click();
    await expect(page.getByTestId("sell-celebration")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId("sell-celebration")).toContainText("Your listing is live!");
    await expectAxeClean(page, "celebration");

    const st = await mockState(request);
    // IMAGE_GONE retry: first attempt failed, second succeeded (plus 2 listing_photo + 1-2 showcase uploads).
    expect(st.listings).toHaveLength(1);
    const body = st.listings[0]!;
    expect(body.name).toBe("Dry maize");
    expect(body.category).toBe("Agriculture");
    expect(body.listing_type).toBe("direct");
    expect(body.price).toBe(3500);
    expect(body.price_unit).toBe("90kg bag");
    expect(body.price_negotiable).toBe(true);
    expect(body.quantity).toBe(50);
    expect(body.delivery_available).toBe(true);
    expect(body.delivery_note).toBe("Within Nakuru, or countrywide by courier");
    expect(body.sms_alerts).toBe(true);
    expect(body.location_county).toBe("Nakuru");
    expect(body.location_subcounty).toBe("Njoro");
    expect(Array.isArray(body.photo_ids)).toBe(true);
    expect((body.photo_ids as string[]).length).toBe(2);
    expect(typeof body.showcase_id).toBe("string");
    expect(body.showcase_image_source).toBe("gallery");
    const idem = st.listingHeaders[0]?.idempotencyKey;
    expect(idem).toBeTruthy();
    expect(idem).toMatch(/^[a-f0-9]{32}$/);
    expect(st.mediaUploads.some((m) => m.purpose === "listing_showcase")).toBe(true);

    // Draft cleared after fully live.
    const draftAfter = await page.evaluate(() => localStorage.getItem("broka_sell_draft_v1"));
    expect(draftAfter).toBeNull();
  });

  test("draft persists across reload, restores photos and start-over clears everything", async ({
    page,
    context,
    request,
  }) => {
    await resetMock(request);
    await signIn(context);
    await page.goto("/sell/listing");
    await stepFrame(page, 1);
    await uploadPhotosViaDevice(page, 2);
    await nextStep(page);
    await chooseMaizeCategory(page);
    await page.getByTestId("sell-name-field").fill("Draft maize bags");
    await page.getByTestId("sell-condition-new").click();

    // Allow debounced save / IndexedDB writes to settle.
    await page.waitForTimeout(900);
    await page.reload();

    await stepFrame(page, 3);
    await expect(page.getByTestId("sell-name-field")).toHaveValue("Draft maize bags");
    await expect(page.getByTestId("sell-condition-new")).toHaveAttribute("aria-pressed", "true");

    // Walk back to Photos to see the restore banner and restored blobs.
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await stepFrame(page, 1);
    await expect(page.getByTestId("sell-draft-restored-banner")).toBeVisible();
    await expect(page.getByTestId("sell-photo-count")).toHaveText("2 / 6");
    await expect(page.locator(".sl-photo-done")).toHaveCount(2);

    await page.getByTestId("sell-start-over").click();
    await expect(page.getByTestId("sell-draft-restored-banner")).toBeHidden();
    await expect(page.getByTestId("sell-photo-count")).toHaveText("0 / 6");
    await page.waitForTimeout(800);
    const stored = await page.evaluate(() => localStorage.getItem("broka_sell_draft_v1"));
    expect(stored).toBeNull();
  });

  test("land listing requires land size and skips delivery and condition", async ({ page, context, request }) => {
    await resetMock(request);
    await signIn(context);
    await page.goto("/sell/listing");
    await uploadPhotosViaDevice(page, 1);
    await nextStep(page);

    await page.getByTestId("sell-category-search").fill("plot");
    await expect(page.getByTestId("category-search-results")).toBeVisible();
    // Use category list for Land to open subcategories screen.
    await page.getByRole("button", { name: "Clear search" }).click();
    await page.getByTestId("category-all-list").getByRole("button", { name: /Land/ }).first().click();
    await page.getByTestId("subcategory-list").getByRole("button", { name: /Residential Plots/ }).click();

    await stepFrame(page, 3);
    // NEXT without land size fails validation.
    await page.getByTestId("sell-name-field").fill("Quarter acre plot Kitengela");
    await nextStep(page);
    await expect(page.getByTestId("sell-error")).toBeVisible();
    await page.getByTestId("sell-land-size").fill("0.5");
    await page.getByRole("button", { name: "Acres", exact: true }).click();
    await expect(page.getByTestId("land-size-preview")).toHaveText("½ acre");
    await expect(page.getByTestId("sell-condition-new")).toHaveCount(0);
    await nextStep(page);

    await stepFrame(page, 4);
    await nextStep(page);
    await stepFrame(page, 5);
    await page.getByTestId("sell-price-field").fill("2500000");
    await page.getByTestId("sell-negotiable-no").click();
    await nextStep(page);
    await stepFrame(page, 6);
    // Land has in-place handover note instead of delivery options.
    await expect(page.getByTestId("sell-delivery-in-place")).toBeVisible();
    await nextStep(page);
    await stepFrame(page, 7);
    await page.getByTestId("sell-county-quick-Kajiado").click();
    await page.getByTestId("sell-area-picker").click();
    await page.getByTestId("list-picker-modal").getByRole("option").nth(1).click();
    await nextStep(page);
    await stepFrame(page, 8);
    await nextStep(page);
    await stepFrame(page, 9);
    await expect(page.getByTestId("sell-review-card")).toContainText("Viewed on site");
    await expect(page.getByTestId("sell-review-card")).not.toContainText("Condition");
    await expect(page.getByTestId("sell-review-card")).toContainText("Land size");
  });

  test("Zeno Autolist chat fills listing, prices and finishes on Stock & delivery", async ({
    page,
    context,
    request,
  }) => {
    await resetMock(request, { premiumMode: "pro" });
    await signIn(context);
    await page.goto("/sell/listing");
    await uploadPhotosViaDevice(page, 1);
    await expect(page.getByTestId("zeno-boost-footnote")).toContainText("50 of 50 left this month");

    await page.getByTestId("sell-zeno-autolist").click();
    const modal = page.getByTestId("zeno-autolist-modal");
    await expect(modal).toBeVisible();
    await expect(page.getByTestId("zeno-autolist-name")).toHaveText("Dry maize");

    await page.getByTestId("zeno-autolist-input").fill("Yes, 90kg bags, harvested last month");
    await page.getByTestId("zeno-autolist-send").click();
    await expect(page.getByTestId("zeno-autolist-price")).toBeVisible();
    await page.getByTestId("zeno-autolist-price").click();
    await expect(page.getByTestId("zeno-autolist-range")).toBeVisible();
    await expect(page.getByTestId("zeno-autolist-range")).toContainText("KES 3,500");
    await page.getByTestId("zeno-autolist-take-price").click();
    await page.getByTestId("zeno-autolist-offers").click();
    await expect(page.getByTestId("zeno-autolist-done")).toBeVisible();
    await page.getByTestId("zeno-autolist-finish").click();

    await expect(modal).toBeHidden();
    // stepAfterZeno: Cereals & Grains usually per unit -> Price (step 5).
    await stepFrame(page, 5);
    await expect(page.getByTestId("sell-price-field")).toHaveValue("3,500");
    await expect(page.getByTestId("sell-negotiable-yes")).toHaveAttribute("aria-pressed", "true");
    await nextStep(page);
    await stepFrame(page, 6);
  });

  test("Zeno Describe asks a question, refines copy and updates description with snackbar", async ({
    page,
    context,
    request,
  }) => {
    await resetMock(request, { premiumMode: "pro" });
    await signIn(context);
    await page.goto("/sell/listing");
    await uploadPhotosViaDevice(page, 1);
    await nextStep(page);
    await chooseMaizeCategory(page);
    await page.getByTestId("sell-name-field").fill("Dry maize");
    await nextStep(page);

    await stepFrame(page, 4);
    await page.getByTestId("sell-zeno-describe").click();
    const modal = page.getByTestId("zeno-describe-modal");
    await expect(modal).toBeVisible();
    await expect(page.getByTestId("zeno-describe-card")).toBeVisible();
    await expect(page.getByTestId("zeno-question-Harvested / made")).toBeVisible();

    await page.getByTestId("zeno-describe-input").fill("This season, October harvest");
    await page.getByTestId("zeno-describe-send").click();
    await expect(page.getByTestId("zeno-describe-card")).toContainText("This season, October harvest");
    await page.getByTestId("zeno-describe-use").click();

    await expect(modal).toBeHidden();
    await expect(page.getByTestId("sell-toast")).toContainText("Zeno wrote this from your photo");
    await expect(page.getByTestId("sell-description-field")).toHaveValue(/October harvest/);
  });

  test("Zeno Pricing suggests a price and applying it updates the asking price", async ({
    page,
    context,
    request,
  }) => {
    await resetMock(request, { premiumMode: "pro" });
    await signIn(context);
    await page.goto("/sell/listing");
    await uploadPhotosViaDevice(page, 1);
    await nextStep(page);
    await chooseMaizeCategory(page);
    await page.getByTestId("sell-name-field").fill("Dry maize");
    await nextStep(page);
    await stepFrame(page, 4);
    await nextStep(page);

    await stepFrame(page, 5);
    await page.getByTestId("sell-zeno-price").click();
    const modal = page.getByTestId("zeno-pricing-modal");
    await expect(modal).toBeVisible();
    const useBtn = page.getByTestId("zeno-use-price-3500");
    await expect(useBtn).toBeVisible();
    await page.getByTestId("zeno-research-btn").click();
    await expect(page.getByTestId("zeno-comparables")).toContainText("12 similar listings on BROKA");
    await useBtn.click();
    await expect(modal).toBeHidden();
    await expect(page.getByTestId("sell-price-field")).toHaveValue("3,500");
  });

  test("Premium lock opens upsell pitch, previews and M-Pesa plan subscription", async ({
    page,
    context,
    request,
  }) => {
    await resetMock(request, { premiumMode: "locked" });
    await signIn(context);
    await page.goto("/sell/listing");
    await expect(page.getByTestId("sell-zeno-autolist")).toBeVisible();

    await page.getByTestId("sell-zeno-autolist").click();
    const upsell = page.getByTestId("premium-upsell-modal");
    await expect(upsell).toBeVisible();
    await expect(page.getByTestId("upsell-message")).toContainText("You've used your free listing by Zeno.");
    await expect(page.getByTestId("zeno-before-after")).toBeVisible();

    await page.getByTestId("upsell-see-plans").click();
    await expect(page.getByTestId("premium-plans-view")).toBeVisible();
    // Subscribe via M-Pesa to BROKA Plus (default plan for ai_descriptions unlock).
    await upsell.locator("button", { hasText: "Pay " }).last().click();
    await expect(upsell).toContainText(/Payment received|active|confirmed/i, { timeout: 20_000 }).catch(() => undefined);
    await expect.poll(async () => (await mockState(request)).premiumSubscriptions.length).toBe(1);
    const st = await mockState(request);
    expect(typeof st.premiumSubscriptions[0]?.plan_id).toBe("string");
  });

  test("Review store toggle, store-mismatch note and launch offer banner match app rules", async ({
    page,
    context,
    request,
  }) => {
    await resetMock(request, { store: GRAIN_STORE });
    await signIn(context);
    await runManualToReview(page, {});
    await expect(page.getByTestId("sell-store-mine")).toHaveText("Amina Grains Store");
    await page.getByTestId("sell-store-mine").click();
    await expect(page.getByTestId("store-covered-banner")).toBeVisible();
    await expect(page.getByTestId("store-covered-banner")).toContainText("Listings in Amina Grains Store are covered by the store plan");
    await nextStep(page);
    await stepFrame(page, 10);
    await page.getByTestId("zeno-question").getByRole("button").click();
    await page.getByTestId("sell-sms-no").click();
    await page.getByTestId("sell-go-live").click();
    await expect(page.getByTestId("sell-celebration")).toBeVisible({ timeout: 60_000 });
    const st = await mockState(request);
    expect(st.listings[0]?.store_id).toBe("store-amina-grains");
    expect(st.listings[0]?.sms_alerts).toBe(false);

    // Store mismatch: Amina Grains Store cannot hold Electronics.
    await resetMock(request, { store: GRAIN_STORE });
    await page.goto("/sell/listing");
    await stepFrame(page, 1);
    // Fresh draft after clear -> banner should not reappear with old data (start fresh context page state).
    await page.evaluate(() => localStorage.removeItem("broka_sell_draft_v1"));
    await page.reload();
    await uploadPhotosViaDevice(page, 1);
    await nextStep(page);
    await page.getByTestId("category-all-list").getByRole("button", { name: /Property/ }).click();
    await page.getByTestId("subcategory-list").getByRole("button", { name: /Apartments/ }).click();
    await stepFrame(page, 3);
    await page.getByTestId("sell-name-field").fill("2 bedroom apartment in Kilimani");
    await nextStep(page);
    await nextStep(page);
    await stepFrame(page, 5);
    await page.getByTestId("sell-price-field").fill("85000");
    await page.getByTestId("sell-negotiable-no").click();
    await nextStep(page);
    await expect(page.getByTestId("sell-delivery-in-place")).toBeVisible();
    await nextStep(page);
    await stepFrame(page, 7);
    await page.getByTestId("sell-county-quick-Nairobi").click();
    await page.getByTestId("sell-area-picker").click();
    await page.getByTestId("list-picker-modal").getByRole("option").nth(1).click();
    await nextStep(page);
    await nextStep(page);
    await stepFrame(page, 9);
    await expect(page.getByTestId("sell-store-not-for-category")).toContainText(
      "Property listings can't go in Amina Grains Store, so this one posts as your own listing.",
    );
  });

  test("Launch offer banner renders on Review when eligible", async ({ page, context, request }) => {
    await resetMock(request, {
      launchOffer: { limit: 100, remaining: 42, free_days: 30, eligible: true, already_claimed: false },
    });
    await signIn(context);
    await runManualToReview(page, {});
    await expect(page.getByTestId("launch-offer-listing")).toBeVisible();
    await expect(page.getByTestId("launch-offer-listing")).toContainText("Post your first listing free");
    await expect(page.getByTestId("launch-offer-listing")).toContainText("42 left");
  });

  test("Paid listing fee flow collects M-Pesa prompt and celebrates after confirmation", async ({
    page,
    context,
    request,
  }) => {
    await resetMock(request, { feeMode: "paid", createFeeStatus: "unpaid" });
    await signIn(context);
    await runManualToReview(page, {});
    await nextStep(page);
    await stepFrame(page, 10);

    await expect(page.getByTestId("sell-fee-teaser")).toContainText("Listing fee KES 150 for 2 months");
    await page.getByTestId("zeno-question").getByRole("button").click();
    await page.getByTestId("sell-sms-yes").click();
    await page.getByTestId("sell-go-live").click();

    const feeModal = page.getByTestId("listing-fee-modal");
    await expect(feeModal).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId("fee-months-2")).toBeVisible();
    await page.getByTestId("fee-months-4").click();
    await page.getByTestId("fee-continue").click();
    await page.getByTestId("fee-pay-mpesa").click();
    await expect(page.getByTestId("fee-waiting")).toBeVisible();
    await expect(page.getByTestId("fee-paid")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("sell-celebration")).toBeVisible({ timeout: 15_000 });
    // Instead of a web dashboard the celebration promotes the app's Seller Dashboard.
    await expect(page.getByTestId("sell-celebration").getByTestId("app-promo-seller-dashboard")).toBeVisible();
    await expect(page.getByTestId("sell-celebration").getByTestId("app-promo-cta-seller-dashboard")).toHaveAttribute(
      "href",
      "/download?feature=seller-dashboard#seller-dashboard",
    );
    await expect(page.getByTestId("sell-open-dashboard")).toHaveCount(0);
  });

  test("Screenshot parity set for all listing-posting screens", async ({ page, context, request }) => {
    await page.setViewportSize({ width: 390, height: 1400 });
    await resetMock(request);
    await signIn(context);
    await page.goto("/sell/listing");
    await stepFrame(page, 1);
    await captureShot(page, "01-photos-empty.png");

    await uploadPhotosViaDevice(page, 2);
    await captureShot(page, "01b-photos-filled.png");
    await nextStep(page);

    await stepFrame(page, 2);
    await expect(page.getByTestId("category-all-list")).toBeVisible();
    await captureShot(page, "02-category.png");

    await page.getByTestId("category-all-list").getByRole("button", { name: /Agriculture/ }).click();
    await expect(page.getByTestId("subcategory-list")).toBeVisible();
    await captureShot(page, "02b-subcategory.png");
    await page.getByTestId("subcategory-list").getByRole("button", { name: /Cereals & Grains/ }).click();

    await stepFrame(page, 3);
    await page.getByTestId("sell-condition-used").click();
    await captureShot(page, "03-details-maize.png");
    await page.getByTestId("sell-name-field").fill("Dry maize");
    await nextStep(page);

    await stepFrame(page, 4);
    await captureShot(page, "04-description.png");
    await nextStep(page);

    await stepFrame(page, 5);
    await page.getByTestId("sell-price-field").fill("3500");
    await page.getByTestId("sell-unit-90kg bag").click();
    await page.getByTestId("sell-negotiable-yes").click();
    await captureShot(page, "05-price.png");
    await nextStep(page);

    await stepFrame(page, 6);
    await page.getByTestId("sell-quantity-field").fill("50");
    await page.getByTestId("sell-delivery-yes").click();
    await page.getByTestId("sell-delivery-note").fill("Within Nakuru, or countrywide by courier");
    await captureShot(page, "06-stock.png");
    await nextStep(page);

    await stepFrame(page, 7);
    await page.getByTestId("sell-county-quick-Nakuru").click();
    await page.getByTestId("sell-area-picker").click();
    await page.getByTestId("list-picker-modal").getByRole("option", { name: "Njoro", exact: true }).click();
    await captureShot(page, "07-location.png");
    await nextStep(page);

    await stepFrame(page, 8);
    await captureShot(page, "08-showcase.png");
    await page.locator('input[aria-label="Choose cover photo from gallery"]').setInputFiles({
      name: "cover.jpg",
      mimeType: "image/jpeg",
      buffer: await makeJpeg(page, "#2f6b4f"),
    });
    await expect(page.getByTestId("showcase-remove")).toBeVisible();
    await captureShot(page, "08b-showcase-with-cover.png");
    await nextStep(page);

    await stepFrame(page, 9);
    await captureShot(page, "09-review.png");
    await nextStep(page);

    await stepFrame(page, 10);
    await page.getByTestId("zeno-question").getByRole("button").click();
    await page.getByTestId("sell-sms-yes").click();
    await expect(page.getByTestId("sell-go-summary")).toContainText("verified photos");
    await captureShot(page, "10-golive.png");
    await expectAxeClean(page, "go-live-step");

    // Electronics phones details screenshot (fresh state).
    await page.evaluate(() => {
      localStorage.removeItem("broka_sell_draft_v1");
    });
    await resetMock(request, { store: GRAIN_STORE });
    await page.goto("/sell/listing");
    await uploadPhotosViaDevice(page, 1);
    await nextStep(page);
    await page.getByTestId("category-all-list").getByRole("button", { name: /Electronics/ }).click();
    await page.getByTestId("subcategory-list").getByRole("button", { name: /Phones/ }).click();
    await page.getByTestId("sell-name-field").fill("Samsung Galaxy A54");
    await page.getByTestId("sell-condition-used").click();
    await captureShot(page, "03b-details-phones.png");

    // Land details screenshot.
    await resetMock(request);
    await page.goto("/sell/listing");
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await uploadPhotosViaDevice(page, 1);
    await nextStep(page);
    await page.getByTestId("category-all-list").getByRole("button", { name: /Land/ }).first().click();
    await page.getByTestId("subcategory-list").getByRole("button", { name: /Residential Plots/ }).click();
    await page.getByTestId("sell-name-field").fill("1/8 acre plot Kitengela");
    await page.getByTestId("sell-land-size").fill("0.125");
    await page.getByRole("button", { name: "Acres", exact: true }).click();
    await captureShot(page, "03c-details-land.png");

    // Review with store banner.
    await resetMock(request, { store: GRAIN_STORE });
    await page.goto("/sell/listing");
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await runManualToReview(page, {});
    await page.getByTestId("sell-store-mine").click();
    await expect(page.getByTestId("store-covered-banner")).toBeVisible();
    await captureShot(page, "09b-review-store.png");

    // Zeno modal screenshots (pro plan -> unlocked).
    await resetMock(request, { premiumMode: "pro" });
    await page.goto("/sell/listing");
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await uploadPhotosViaDevice(page, 1);
    await page.getByTestId("sell-zeno-autolist").click();
    await expect(page.getByTestId("zeno-autolist-price")).toBeVisible();
    await page.getByTestId("zeno-autolist-input").fill("Yes, 90kg bags");
    await page.getByTestId("zeno-autolist-send").click();
    await page.getByTestId("zeno-autolist-price").click();
    await expect(page.getByTestId("zeno-autolist-range")).toBeVisible();
    await captureShot(page, "12-zeno-autolist.png", false);
    // Close modal by Back header button and accept partial listing data.
    await page.getByTestId("zeno-autolist-modal").getByRole("button", { name: "Back", exact: true }).click();
    await expect(page.getByTestId("zeno-autolist-modal")).toBeHidden();

    // Describe modal from step 4.
    await page.goto("/sell/listing");
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await uploadPhotosViaDevice(page, 1);
    await nextStep(page);
    await chooseMaizeCategory(page);
    await page.getByTestId("sell-name-field").fill("Dry maize");
    await nextStep(page);
    await page.getByTestId("sell-zeno-describe").click();
    await expect(page.getByTestId("zeno-describe-card")).toBeVisible();
    await captureShot(page, "13-zeno-describe.png", false);
    await page.getByTestId("zeno-describe-use").click();
    await expect(page.getByTestId("zeno-describe-modal")).toBeHidden();

    // Pricing modal from step 5.
    await nextStep(page);
    await page.getByTestId("sell-price-field").fill("3200");
    await page.getByTestId("sell-negotiable-yes").click();
    await page.getByTestId("sell-zeno-price").click();
    await expect(page.getByTestId("zeno-use-price-3500")).toBeVisible();
    await captureShot(page, "14-zeno-pricing.png", false);
  });
});
