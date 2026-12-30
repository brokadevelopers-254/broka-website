import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const routes = [
  { name: "home", path: "/" },
  { name: "browse", path: "/browse" },
  { name: "stores", path: "/stores" },
  { name: "contact", path: "/contact" },
  { name: "how it works", path: "/how-it-works" },
  { name: "escrow guide", path: "/escrow" },
  { name: "Zeno", path: "/zeno" },
];

const viewports = [
  { name: "mobile", width: 375, height: 812 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1280, height: 900 },
];

async function expectNoAxeViolations(page: Page, path: string, viewport: { width: number; height: number }) {
  await page.setViewportSize({ width: viewport.width, height: viewport.height });
  const response = await page.goto(path, { waitUntil: "domcontentloaded" });

  expect(response?.status(), `${path} should respond successfully`).toBe(200);
  await expect(page.locator("#main")).toBeVisible();
  await page.waitForLoadState("networkidle", { timeout: 12_000 }).catch(() => undefined);

  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"])
    .analyze();

  expect(
    violations.map(({ id, impact, help, nodes }) => ({
      id,
      impact,
      help,
      affected: nodes.map(({ target }) => target),
    })),
  ).toEqual([]);
}

/**
 * A listing page that exists right now. Listings are live API data, so a fixed
 * id stops working as soon as that listing is sold or removed (the previous
 * fixture started answering 404 and failed every run). This takes the listing
 * links /browse renders and returns the first one that opens.
 */
async function liveListingPath(request: APIRequestContext): Promise<string | null> {
  const browse = await request.get("/browse");
  if (!browse.ok()) return null;
  const html = await browse.text();
  const ids = [...new Set([...html.matchAll(/href="\/listings\/([A-Za-z0-9-]{1,64})"/g)].map((match) => match[1]))];
  for (const id of ids.slice(0, 8)) {
    const path = `/listings/${id}`;
    if ((await request.get(path)).status() === 200) return path;
  }
  return null;
}

for (const route of routes) {
  for (const viewport of viewports) {
    test(`${route.name} has no axe violations at ${viewport.name}`, async ({ page }) => {
      await expectNoAxeViolations(page, route.path, viewport);
    });
  }
}

for (const viewport of viewports) {
  test(`listing detail has no axe violations at ${viewport.name}`, async ({ page, request }) => {
    const path = await liveListingPath(request);
    test.skip(!path, "The BROKA API returned no listing to open");
    await expectNoAxeViolations(page, path!, viewport);
  });
}

test("terms clarify independent escrow services", async ({ page }) => {
  await page.goto("/terms", { waitUntil: "domcontentloaded" });
  const legal = page.locator(".legal");
  await expect(legal).toContainText("independent third-party escrow services");
  await expect(legal).toContainText("BROKA does not operate or guarantee an escrow provider");
});

test("How It Works links to the dedicated escrow guide", async ({ page }) => {
  await page.goto("/how-it-works", { waitUntil: "domcontentloaded" });
  const section = page.getByRole("region", { name: "Learn how independent escrow works." });
  await expect(section).toBeVisible();
  await expect(section).toContainText("independent escrow service");
  await expect(section.getByRole("link", { name: "Visit the escrow guide" })).toHaveAttribute("href", "/escrow");
});

test("dedicated escrow guide explains provider independence and offers on-demand video", async ({ page }) => {
  await page.route("https://videos.broka.co.ke/education/escrow-explainer.mp4", (route) => route.abort());
  await page.goto("/escrow", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Understand escrow before you pay.");
  const section = page.getByRole("region", { name: "What does escrow do?" });
  await expect(section).toBeVisible();
  await expect(section).toContainText("independent escrow service");
  await expect(section).toContainText("BROKA does not receive, process, hold, release or guarantee buyer-seller payments");
  const play = section.getByRole("button", { name: "Play the escrow explainer video, 1 minute 15 seconds" });
  await expect(play).toBeVisible();
  await expect(section.locator("video")).toHaveCount(0);
  await expect(section.getByRole("link", { name: /payment and escrow terms/ })).toHaveAttribute("href", "/terms#payments");
  await play.click();
  await expect(section.locator("video")).toHaveAttribute("src", "https://videos.broka.co.ke/education/escrow-explainer.mp4");
  await expect(page.getByRole("heading", { name: "Know what you’re agreeing to." })).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/auction/i);
});

test("homepage offers real search and category routes instead of live product cards", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.route("**/api/launch-offers", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      listing_free: { limit: 50, claimed: 0, remaining: 50, free_days: 60, enabled: true },
      store_free: { limit: 10, claimed: 0, remaining: 10, free_days: 60, enabled: true },
    }),
  }));
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".hdr-status")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Launch offers — free to start" })).toBeVisible();
  await expect(page.getByTestId("launch-offer-listing-row")).toContainText("First 50 listings free");
  await expect(page.getByTestId("launch-offer-store-row")).toContainText("First 10 online stores free");
  const headerBox = await page.locator(".hdr").boundingBox();
  const offerBox = await page.getByTestId("launch-offers").boundingBox();
  expect(headerBox).not.toBeNull();
  expect(offerBox).not.toBeNull();
  expect(offerBox!.y).toBeGreaterThanOrEqual(headerBox!.y + headerBox!.height + 6);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await expect(page.locator(".hdr-word-tag")).toHaveText("The future of intelligent commerce");
  await expect(page.locator(".hp-kicker")).toContainText("The future of intelligent commerce");
  await expect(page.getByRole("combobox", { name: "Search the marketplace" })).toBeVisible();
  await expect(page.locator(".hp-cat")).toHaveCount(8);
  await expect(page.locator(".lcard-product")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Explore Electronics in the marketplace" }))
    .toHaveAttribute("href", "/browse/electronics");
  await expect(page.getByRole("link", { name: "Explore Fashion in the marketplace" }))
    .toHaveAttribute("href", "/browse/fashion");
  await expect(page.getByRole("link", { name: "Explore Home & Furniture in the marketplace" }))
    .toHaveAttribute("href", "/browse/home-and-furniture");
  await expect(page.getByRole("link", { name: "Explore Automobiles in the marketplace" }))
    .toHaveAttribute("href", "/browse/automobiles");
});

test("homepage search avoids a duplicate empty-query overlay but keeps typed suggestions", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.route("**/api/search-suggestions**", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ items: [{ id: "sample-1", name: "iPhone 15", category: "Electronics" }] }),
  }));
  await page.goto("/", { waitUntil: "domcontentloaded" });

  const search = page.getByRole("combobox", { name: "Search the marketplace" });
  const popup = page.locator(".hp-hero-search .sform-suggestions");
  await search.click();
  await expect(search).toHaveAttribute("aria-expanded", "false");
  await expect(popup).toBeHidden();
  await expect(page.locator(".hp-chips")).toBeVisible();

  await search.fill("iphone");
  await expect(popup).toBeVisible();
  await expect(popup).toContainText("iPhone 15");
});

test("mobile marketplace category artwork uses moderate landscape cards", async ({ page }) => {
  const viewportWidth = 375;
  await page.setViewportSize({ width: viewportWidth, height: 812 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/browse", { waitUntil: "domcontentloaded" });

  // Phone cards are min(64vw, 230px) wide at 1.65:1 (app/redesign.css, "Slightly
  // reduce mobile category cards"): about 61% of a 375px screen, 139px tall.
  const card = page.locator(".browse-category-rail .category-card").nth(1);
  await expect(card).toBeVisible();
  const box = await card.boundingBox();
  expect(box, "category card should have a measurable box").not.toBeNull();
  expect(box!.width, "category artwork card should remain large enough to browse").toBeGreaterThan(viewportWidth * 0.55);
  expect(box!.width, "category artwork card should leave a visible neighboring-card peek").toBeLessThan(viewportWidth * 0.7);
  expect(box!.height, "category artwork card should keep a comfortable landscape height").toBeGreaterThan(120);
  expect(box!.height, "category artwork card should avoid dominating the viewport").toBeLessThan(170);
  expect(box!.width / box!.height, "category artwork card should be clearly rectangular").toBeGreaterThan(1.4);

  // On phones the rail is swiped; only the "next" arrow is shown.
  await expect(page.locator(".category-card-nav-prev")).toBeHidden();
  const next = await page.locator(".category-card-nav-next").boundingBox();
  const visibleCard = page.locator(".browse-category-rail .category-card").first();
  const icon = await visibleCard.locator(".category-card-icon").boundingBox();
  const label = await visibleCard.locator(".category-card-name").boundingBox();
  expect(next, "next arrow should have a measurable box").not.toBeNull();
  expect(icon, "category icon should have a measurable box").not.toBeNull();
  expect(label, "category label should have a measurable box").not.toBeNull();
  const overlaps = (a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) =>
    a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
  expect(overlaps(next!, icon!), "the carousel arrow should not cover the category icon").toBe(false);
  expect(overlaps(next!, label!), "the carousel arrow should not cover the category label").toBe(false);
});

test("browse category rail drops Trending and scrolls horizontally at every width", async ({ page }) => {
  for (const width of [375, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/browse", { waitUntil: "domcontentloaded" });

    const rail = page.locator(".browse-v0-category-rail");
    await expect(rail).toBeVisible();
    // The Trending destination card is gone; the first card is the shop directory.
    await expect(rail.locator(".category-card", { hasText: "Trending" })).toHaveCount(0);
    await expect(rail.locator(".category-card").first()).toContainText("Stores");

    const metrics = await rail.evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        display: cs.display,
        overflowX: cs.overflowX,
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      };
    });
    expect(metrics.display, `rail should be a flex row at ${width}px`).toBe("flex");
    expect(metrics.overflowX, `rail should allow horizontal scroll at ${width}px`).toBe("auto");
    expect(metrics.scrollWidth, `cards should overflow the rail at ${width}px`).toBeGreaterThan(metrics.clientWidth + 100);

    await rail.evaluate((el) => { el.scrollLeft = 260; });
    await expect.poll(() => rail.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  }
});

test("browse category rail advances horizontally on its own at every width", async ({ page }) => {
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/browse", { waitUntil: "domcontentloaded" });

    const rail = page.locator(".browse-v0-category-rail");
    await expect(rail).toBeVisible();
    await expect
      .poll(() => rail.evaluate((el) => el.scrollLeft), { timeout: 9_000 })
      .toBeGreaterThan(0);
  }
});

test("homepage explains the Discover–Compare–Connect flow", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/", { waitUntil: "domcontentloaded" });

  const section = page.locator(".hp-steps");
  await expect(section.getByRole("heading", { level: 2 })).toHaveText("Three steps from “I need this” to a seller.");
  await expect(section.locator(".hp-step")).toHaveCount(3);
  await expect(section.locator(".hp-step-title")).toContainText(["Discover", "Compare", "Connect"]);
  await expect(section).toContainText("BROKA does not process or hold payments");
  await expect(section).not.toContainText(/escrow|m-pesa/i);

  const pageWidth = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(pageWidth.content, "trust card should not cause horizontal page scrolling").toBeLessThanOrEqual(pageWidth.viewport);
});

test("homepage closing call to action offers clear buyer and seller routes", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const section = page.getByRole("region", { name: "Make your next deal a clearer one." });
  await expect(section.getByRole("link", { name: /Explore the marketplace/ })).toHaveAttribute("href", "/browse");
  await expect(section.getByRole("link", { name: /Create a listing/ })).toHaveAttribute("href", "/sell");
  await expect(section.getByRole("link", { name: /Read the FAQ/ })).toHaveAttribute("href", "/faq");
  const pageWidth = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
  expect(pageWidth.content, "closing CTA should not cause horizontal scrolling on a phone").toBeLessThanOrEqual(pageWidth.viewport);
});

test("desktop navigation dropdown opens by keyboard and Escape restores focus", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle", { timeout: 12_000 }).catch(() => undefined);
  await page.waitForTimeout(250);
  const trigger = page.getByRole("link", { name: "Marketplace", exact: true });
  const menu = page.locator("#nav-marketplace-links");
  await trigger.focus();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(menu.getByRole("link", { name: /Browse all products/ })).toBeVisible();
  await trigger.press("ArrowDown");
  await expect(menu.getByRole("link", { name: /Browse all products/ })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
});

test("mobile navigation opens, routes, and closes after selection", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle", { timeout: 12_000 }).catch(() => undefined);
  const openButton = page.getByRole("button", { name: "Open menu" });
  await openButton.click();
  const mobileNav = page.locator("#mobile-nav");
  await expect(mobileNav).toHaveAttribute("aria-hidden", "false");
  await mobileNav.getByRole("link", { name: /Browse all products/ }).click();
  await expect(page).toHaveURL(/\/browse(?:\?.*)?$/);
  await expect(page.getByRole("button", { name: "Open menu" })).toHaveAttribute("aria-expanded", "false");
  await expect(mobileNav).toHaveAttribute("aria-hidden", "true");
});

test("homepage seller showcase presents an illustrative image and direct listing path", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/", { waitUntil: "domcontentloaded" });

  const section = page.locator(".hp-sellers");
  await section.scrollIntoViewIfNeeded();
  await page.waitForTimeout(900);
  await expect(section.getByRole("heading", { name: "Turn what you already have into your next sale." })).toBeVisible();
  const preview = section.locator(".hp-sellers-photo");
  await expect(preview).toContainText("Illustrative image");
  await expect(preview).toContainText("Put your products in view");
  await expect(section).toContainText("Clear listings, quickly");
  await expect(preview).not.toContainText(/escrow|m-pesa|checkout|buy now/i);
  await expect(section.getByRole("link", { name: /Create a listing/ })).toHaveAttribute("href", "/sell");

  await expect(preview.locator("img")).toHaveAttribute("src", /seller-studio.webp/);
  const pageWidth = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
  expect(pageWidth.content, "seller showcase should not cause horizontal page scrolling").toBeLessThanOrEqual(pageWidth.viewport);
});

test("search combobox exposes an operable listbox and closes with Escape", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/browse", { waitUntil: "domcontentloaded" });

  const combobox = page.getByRole("combobox").first();
  await expect(combobox).toBeVisible();
  await combobox.focus();
  await expect(combobox).toHaveAttribute("aria-expanded", "true");

  const controlsId = await combobox.getAttribute("aria-controls");
  expect(controlsId).toBeTruthy();
  const listbox = page.getByRole("listbox").first();
  await expect(listbox).toBeVisible();
  expect(await listbox.getAttribute("id")).toBe(controlsId);

  if (await page.getByRole("option").count()) {
    await combobox.press("ArrowDown");
    const activeId = await combobox.getAttribute("aria-activedescendant");
    expect(activeId).toBeTruthy();
    const activeOption = await page.evaluate((id) => {
      const element = id ? document.getElementById(id) : null;
      return element?.getAttribute("aria-selected");
    }, activeId);
    expect(activeOption).toBe("true");
  }

  await combobox.press("Escape");
  await expect(combobox).toHaveAttribute("aria-expanded", "false");
});

test("mobile Browse controls provide 44px hit areas at phone and tablet widths", async ({ page }) => {
  for (const width of [375, 768]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/browse", { waitUntil: "domcontentloaded" });

    for (const selector of [
      ".hdr-search",
      ".hdr-burger",
      ".browse-category-rail .chip",
      ".category-ticker-group .chip",
      ".sform-search-submit",
    ]) {
      const target = page.locator(selector).first();
      await expect(target, `${selector} should exist at ${width}px`).toBeVisible();
      const box = await target.boundingBox();
      expect(box, `${selector} should have a measurable box`).not.toBeNull();
      expect(box!.width, `${selector} width at ${width}px`).toBeGreaterThanOrEqual(44);
      expect(box!.height, `${selector} height at ${width}px`).toBeGreaterThanOrEqual(44);
    }
  }
});

test("contact enquiry category choices retain button and pressed-state semantics", async ({ page }) => {
  await page.goto("/contact", { waitUntil: "domcontentloaded" });
  const group = page.getByRole("group", { name: "Enquiry category" });
  const choices = group.getByRole("button");
  await expect(choices.first()).toBeVisible();
  await choices.nth(1).click();
  await expect(choices.nth(1)).toHaveAttribute("aria-pressed", "true");
});


test("homepage mobile quick actions lead directly to browse and sell", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const dock = page.getByRole("navigation", { name: "Quick actions" });
  await expect(dock).toBeVisible();
  await expect(dock.getByRole("link", { name: /Browse marketplace/ })).toHaveAttribute("href", "/browse");
  await expect(dock.getByRole("link", { name: /^Sell/ })).toHaveAttribute("href", "/sell");
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(dock).toBeHidden();
});
