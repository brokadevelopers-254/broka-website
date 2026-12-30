import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext } from "@playwright/test";

const API = "http://127.0.0.1:4014";
function offer(limit: number, remaining: number, already_claimed = false) {
  return { limit, remaining, claimed: limit - remaining, free_days: 60, enabled: false, already_claimed };
}
const available = { listing_free: offer(50, 23), store_free: offer(10, 4) };
async function setOffers(request: APIRequestContext, offers: unknown, error = false) {
  await request.post(`${API}/__test/launch-offers`, { data: { offers, error } });
}

test.beforeEach(async ({ request }) => {
  await request.post(`${API}/__test/reset`, { data: { launchOffers: available } });
});

for (const width of [375, 768, 1440]) {
  test(`live launch offers are prominent and accessible at ${width}px`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const card = page.getByTestId("launch-offers");
    await expect(card).toBeVisible();
    await expect(card).toContainText("First 50 listings free");
    await expect(card).toContainText("23 left");
    await expect(card).toContainText("First 10 online stores free");
    await expect(card).toContainText("4 left");
    await expect(card.getByRole("link", { name: "Post free" })).toHaveAttribute("href", "/sell/listing");
    await expect(card.getByRole("link", { name: "Open free" })).toHaveAttribute("href", "/store-explainer");
    const rect = await card.boundingBox();
    const hero = await page.locator(".hp-hero").boundingBox();
    expect(rect!.y).toBeGreaterThanOrEqual(0);
    expect(rect!.y).toBeLessThan(250);
    expect(rect!.y + rect!.height).toBeLessThanOrEqual(hero!.y + 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const axe = await new AxeBuilder({ page }).include('[data-testid="launch-offers"]').analyze();
    expect(axe.violations).toEqual([]);
    const response = await request.get("/api/launch-offers");
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toBe("no-store");
    const data = await response.json();
    expect(data.listing_free.eligible).toBeUndefined();
    expect(data.listing_free.already_claimed).toBeUndefined();
  });
}

test("the free online-store offer opens the benefits page before setup", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("launch-offer-store-cta").click();
  await expect(page).toHaveURL(/\/store-explainer$/);
  await expect(page.getByTestId("store-explainer")).toBeVisible();
  await expect(page.getByRole("heading", { name: /Your shop, all together\. One link to share/ })).toBeVisible();
  await expect(page.getByTestId("storefront-preview")).toBeVisible();
  const heroOffer = page.getByTestId("store-explainer-offer");
  await expect(heroOffer).toBeVisible();
  await expect(heroOffer).toContainText("First 10 online stores free");
  await expect(heroOffer).toContainText("Free setup + 60 days on BROKA");
  await expect(heroOffer).toContainText("4 left");
  await expect(page.getByTestId("store-explainer-cta")).toContainText("Create my free store");
  await expect(page.getByTestId("store-explainer")).toContainText("One link for your whole range");
  await expect(page.getByTestId("store-explainer")).toContainText("A storefront that feels like yours");
  await expect(page.getByTestId("store-explainer")).toContainText("Reach beyond your saved contacts");
  await expect(page.getByTestId("store-explainer")).toContainText("WhatsApp, Instagram, Facebook");
  await expect(page.getByTestId("store-explainer")).toContainText("without installing an app");
  await expect(page.getByTestId("store-explainer")).toContainText("order requests");
  await expect(page.getByTestId("store-explainer-payments-note")).toContainText("BROKA doesn't hold payments");
  const screen = page.getByTestId("storefront-preview-phone-screen");
  const benefit = page.getByTestId("storefront-preview-benefit");
  await expect(benefit).toContainText("one polished link to explore your store");
  await expect(screen).toHaveAttribute("alt", /Messages visible in the bottom navigation/);
  const catalogueTab = page.getByRole("tab", { name: /Product range/ });
  await catalogueTab.click();
  await expect(catalogueTab).toHaveAttribute("aria-selected", "true");
  await expect(benefit).toContainText("compare and find a favourite");
  await expect(screen).toHaveAttribute("alt", /catalogue route.*eight listings.*Messages visible/);
  const detailsTab = page.getByRole("tab", { name: /Store details/ });
  await detailsTab.click();
  await expect(detailsTab).toHaveAttribute("aria-selected", "true");
  await expect(benefit).toContainText("Share your story and useful details up front");
  await expect(screen).toHaveAttribute("alt", /details route.*Messages visible/);
  const messagesTab = page.getByRole("tab", { name: /Messages/ });
  await messagesTab.click();
  await expect(messagesTab).toHaveAttribute("aria-selected", "true");
  await expect(benefit).toContainText("keep the conversation close to the purchase");
  await expect(screen).toHaveAttribute("alt", /actual Messages route.*sample product conversation/);
  const dashboardTab = page.getByRole("tab", { name: /Store dashboard/ });
  await dashboardTab.click();
  await expect(dashboardTab).toHaveAttribute("aria-selected", "true");
  await expect(benefit).toContainText("orders waiting for a reply");
  await expect(screen).toHaveAttribute("alt", /BROKA My Store dashboard/);
  await expect(page.locator(".ss-preview-screen-count")).toContainText("05");
  await expect(page.getByTestId("storefront-preview")).toContainText("not live seller data");
});

test("the explainer offer refreshes live remaining slots and hides when the offer is exhausted", async ({ page, request }) => {
  await setOffers(request, { listing_free: offer(50, 23), store_free: offer(10, 1) });
  await page.goto("/store-explainer");
  const heroOffer = page.getByTestId("store-explainer-offer");
  await expect(heroOffer).toBeVisible();
  await expect(heroOffer).toContainText("First 10 online stores free");
  await expect(heroOffer).toContainText("1 left");
  await expect(page.getByTestId("store-explainer-cta")).toContainText("Create my free store");

  await setOffers(request, { listing_free: offer(50, 23), store_free: offer(10, 0) });
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(heroOffer).toHaveCount(0);
  await expect(page.getByTestId("store-explainer-cta")).toContainText("Create my store");
});

test("each exhausted offer vanishes and the card disappears when both run out", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByTestId("launch-offer-listing-row")).toBeVisible();
  await setOffers(request, { listing_free: offer(50, 0), store_free: offer(10, 2) });
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByTestId("launch-offer-listing-row")).toHaveCount(0);
  await expect(page.getByTestId("launch-offer-store-row")).toContainText("2 left");
  await setOffers(request, { listing_free: offer(50, 0), store_free: offer(10, 0) });
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByTestId("launch-offers")).toHaveCount(0);
  await expect(page.locator(".hp-hero")).toBeVisible();
});

test("minute refresh removes the final slots without a page reload", async ({ page, request }) => {
  await page.clock.install();
  await page.goto("/");
  await expect(page.getByTestId("launch-offers")).toBeVisible();
  await setOffers(request, { listing_free: offer(50, 0), store_free: offer(10, 0) });
  await page.clock.runFor(60_100);
  await expect(page.getByTestId("launch-offers")).toHaveCount(0);
});

test("signed-in visitors do not see offers they have already claimed", async ({ page, request, context }) => {
  await setOffers(request, { listing_free: offer(50, 23, true), store_free: offer(10, 4, false) });
  await context.addCookies([{ name: "broka_at", value: "listing-test-access-token", url: "http://127.0.0.1:3014" }]);
  await page.goto("/");
  await expect(page.getByTestId("launch-offer-store-row")).toBeVisible();
  await expect(page.getByTestId("launch-offer-listing-row")).toHaveCount(0);
  await setOffers(request, { listing_free: offer(50, 23, true), store_free: offer(10, 4, true) });
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByTestId("launch-offers")).toHaveCount(0);
});

test("API failure hides stale counts; a later successful read restores offers", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByTestId("launch-offers")).toBeVisible();
  await setOffers(request, available, true);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByTestId("launch-offers")).toHaveCount(0);
  await setOffers(request, available);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByTestId("launch-offers")).toBeVisible();
});

test("marketplace visitors also see the offers above the listings", async ({ page }) => {
  await page.goto("/browse");
  await expect(page.getByTestId("launch-offers")).toBeVisible();
});

test("zero-limit offers never leave a promotional placeholder", async ({ page, request }) => {
  await setOffers(request, { listing_free: offer(0, 0), store_free: offer(0, 0) });
  const loaded = page.waitForResponse("**/api/launch-offers");
  await page.goto("/");
  await loaded;
  await expect(page.getByTestId("launch-offers")).toHaveCount(0);
});

test("invalid sessions do not fall back to advertising public free offers", async ({ page, context }) => {
  await context.addCookies([{ name: "broka_at", value: "invalid-token", url: "http://127.0.0.1:3014" }]);
  const checked = page.waitForResponse("**/api/launch-offers");
  await page.goto("/");
  expect((await checked).status()).toBe(401);
  await expect(page.getByTestId("launch-offers")).toHaveCount(0);
});

test("account hub exposes the same offers above the profile", async ({ page, context }) => {
  await context.addCookies([{ name: "broka_at", value: "listing-test-access-token", url: "http://127.0.0.1:3014" }]);
  await page.goto("/account");
  await expect(page.getByTestId("signed-in-hub")).toBeVisible();
  await expect(page.getByTestId("signed-in-hub").getByTestId("launch-offers")).toBeVisible();
});
