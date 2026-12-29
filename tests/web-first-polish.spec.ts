import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const MOCK_URL = "http://127.0.0.1:4022";
const FIXTURE_DIR = path.join(process.cwd(), "tests", "fixtures", "listing");

async function resetMock(request: Page["request"]) {
  const res = await request.post(`${MOCK_URL}/__test/reset`, { data: {} });
  expect(res.ok()).toBe(true);
}

async function signIn(page: Page, phone = "0799999999") {
  const res = await page.context().request.post("/api/auth/login", {
    headers: { "X-Broka-Web": "1" },
    data: { phone, password: "Secret123" },
  });
  expect(res.status()).toBe(200);
  return res.json();
}

async function expectNoAxe(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"])
    .analyze();
  expect(
    violations.map(({ id, help, nodes }) => ({
      id,
      help,
      targets: nodes.map((n) => n.target),
    })),
    `${label} axe violations`,
  ).toEqual([]);
  const dims = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(dims.scroll, `${label} horizontal overflow`).toBeLessThanOrEqual(dims.client);
}

test.beforeEach(async ({ page, request }) => {
  await resetMock(request);
  await page.route("https://img.test/**", async (route) => {
    const name = path.basename(new URL(route.request().url()).pathname);
    const file = path.join(FIXTURE_DIR, name);
    if (fs.existsSync(file)) {
      await route.fulfill({ status: 200, contentType: "image/jpeg", body: fs.readFileSync(file) });
    } else {
      await route.fulfill({ status: 404, body: "missing fixture" });
    }
  });
});

test.describe("web-first navigation and account polish", () => {
  test("mobile drawer leads with Create account, Sign in and Open your online store, all visible at once", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Open menu" }).click();

    const nav = page.locator("#mobile-nav");
    await expect(nav).toHaveAttribute("aria-hidden", "false");

    const create = nav.getByRole("link", { name: /Create account/ });
    const signInLink = nav.getByRole("link", { name: "Sign in / Account" });
    const storeLink = nav.getByRole("link", { name: /Open your online store/ });
    for (const link of [create, signInLink, storeLink]) {
      await expect(link).toBeVisible();
      const box = (await link.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(68);
      expect(box.y + box.height).toBeLessThanOrEqual(844);
    }

    // Create account comes before Sign in, and store entry comes right after.
    const createBox = (await create.boundingBox())!;
    const signInBox = (await signInLink.boundingBox())!;
    const storeBox = (await storeLink.boundingBox())!;
    expect(Math.abs(createBox.y - signInBox.y)).toBeLessThan(4);
    expect(createBox.x).toBeLessThan(signInBox.x);
    expect(storeBox.y).toBeGreaterThan(signInBox.y + signInBox.height - 2);

    // About links collapse by default so they never bury the primary actions.
    const aboutDetails = nav.locator("details.mobile-nav-about");
    await expect(aboutDetails).not.toHaveAttribute("open", "");
    const aboutLink = nav.getByRole("link", { name: "What is BROKA" });
    await expect(aboutLink).toBeHidden();
    await aboutDetails.locator("summary").click();
    await expect(aboutLink).toBeVisible();
    await aboutDetails.locator("summary").click();
    await expect(aboutLink).toBeHidden();

    // Utility links stay secondary and reachable.
    await expect(nav.getByRole("link", { name: "FAQ" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Get the app" })).toBeVisible();

    // Tapping store entry opens the web store flow (explainer for a first-timer), not an app download.
    await storeLink.click();
    await expect(page).toHaveURL(/\/store-explainer/);
    await expect(page.getByTestId("store-explainer")).toBeVisible();
    expect(await page.locator("main").count()).toBe(1);
  });

  test("desktop header keeps Sign in, Sign up and Open a store inside the bar at every desktop width", async ({ page }) => {
    for (const width of [981, 1024, 1100, 1180, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/", { waitUntil: "domcontentloaded" });

      const storeLink = page.locator("a.hdr-store-link");
      const signup = page.locator("a.hdr-cta");
      const account = page.locator("a.hdr-account");
      await expect(storeLink).toHaveAttribute("href", "/store-entry");
      await expect(storeLink).toContainText("Open a store");
      await expect(signup).toHaveAttribute("href", "/account?mode=register");
      await expect(account).toHaveAttribute("href", "/account");

      const fit = await page.evaluate(() => {
        const inner = document.querySelector(".hdr-inner")!.getBoundingClientRect();
        const actions = document.querySelector(".hdr-actions")!.getBoundingClientRect();
        return {
          actionsRight: actions.right,
          innerRight: inner.right,
          viewport: window.innerWidth,
          scrollW: document.documentElement.scrollWidth,
          docW: document.documentElement.clientWidth,
        };
      });
      expect(fit.actionsRight, `actions inside wrap at ${width}`).toBeLessThanOrEqual(fit.innerRight + 1);
      expect(fit.actionsRight, `actions inside viewport at ${width}`).toBeLessThanOrEqual(fit.viewport);
      expect(fit.scrollW).toBeLessThanOrEqual(fit.docW);
    }

    // Header doesn't repeat a redundant Sign up pill while already on the account page.
    await page.goto("/account", { waitUntil: "domcontentloaded" });
    await expect(page.locator("a.hdr-cta")).toHaveCount(0);
  });

  for (const viewport of [
    { width: 375, height: 812 },
    { width: 390, height: 844 },
  ]) {
    test(`sign-in form is the main content above the fold at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/account", { waitUntil: "networkidle" }).catch(() => undefined);
      await expect(page.getByTestId("login-form")).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(250);

      const metrics = await page.evaluate(() => {
        const h1s = document.querySelectorAll("h1");
        const card = document.querySelector(".auth-card")!.getBoundingClientRect();
        const showcase = document.querySelector(".auth-showcase")!.getBoundingClientRect();
        const cta = document.querySelector(".auth-cta.full")!.getBoundingClientRect();
        return {
          h1Count: h1s.length,
          h1Text: h1s[0]?.textContent?.trim(),
          cardTop: card.top,
          showcaseTop: showcase.top,
          ctaBottom: cta.bottom,
          viewportH: window.innerHeight,
        };
      });
      expect(metrics.h1Count).toBe(1);
      expect(metrics.h1Text).toBe("Sign in or create your account");
      expect(metrics.cardTop).toBeLessThan(200);
      expect(metrics.showcaseTop).toBeGreaterThan(metrics.cardTop + 200);
      expect(metrics.ctaBottom).toBeLessThan(metrics.viewportH);

      // Inner inputs are transparent with no inner focus rectangle of their own.
      const phone = page.locator(".auth-phone-field input");
      await phone.focus();
      const phoneStyles = await phone.evaluate((el) => {
        const cs = getComputedStyle(el);
        return { outlineStyle: cs.outlineStyle, bg: cs.backgroundColor, borderTopWidth: cs.borderTopWidth };
      });
      expect(phoneStyles.outlineStyle).toBe("none");
      expect(phoneStyles.bg).toBe("rgba(0, 0, 0, 0)");
      expect(phoneStyles.borderTopWidth).toBe("0px");

      const pw = page.locator('.auth-input-shell input[type="password"]');
      await pw.focus();
      const pwStyles = await pw.evaluate((el) => {
        const cs = getComputedStyle(el);
        return { outlineStyle: cs.outlineStyle, bg: cs.backgroundColor, borderTopWidth: cs.borderTopWidth };
      });
      expect(pwStyles.outlineStyle).toBe("none");
      expect(pwStyles.bg).toBe("rgba(0, 0, 0, 0)");

      // Following a footer link to ?mode=register from /account switches the active tab.
      await page.locator(".ftr").getByRole("link", { name: "Create an account" }).click();
      await expect(page).toHaveURL(/\/account\?mode=register/);
      await expect(page.getByRole("button", { name: "Create Account", exact: true })).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByRole("button", { name: "Create Account", exact: true })).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByTestId("register-wizard")).toBeVisible();
      await expect(page).toHaveTitle(/Sign in or create your BROKA account/);

      await expectNoAxe(page, "register page");
    });
  }

  test("client-side mode links and Login/Create Account tabs stay in sync", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/account", { waitUntil: "networkidle" }).catch(() => undefined);
    await page.getByRole("button", { name: "Create Account", exact: true }).click();
    await expect(page.getByTestId("register-wizard")).toBeVisible();
    await page.getByRole("button", { name: "Login", exact: true }).click();
    await expect(page.getByTestId("login-form")).toBeVisible();
    await expect(page.locator(".auth-welcome-title")).toHaveText("Welcome back");
    await expectNoAxe(page, "login page desktop");
  });

  test("ported pages let the glowing cosmic background show instead of painting solid black", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    // Public listing detail, store explainer, stores directory and sell marketing page.
    await page.goto("/listings/listing-1", { waitUntil: "networkidle" }).catch(() => undefined);
    await expect(page.getByTestId("product-screen")).toBeVisible();
    const listingBg = await page.evaluate(() => {
      const pageBg = getComputedStyle(document.querySelector(".ld-page")!).backgroundColor;
      const posterZ = Number(getComputedStyle(document.querySelector(".netbg-poster")!).zIndex || 0);
      const canvas = document.querySelector(".netbg-particles") as HTMLCanvasElement;
      const canvasZ = Number(getComputedStyle(canvas).zIndex || 0);
      const header = document.querySelector(".ld-app-header")!.getBoundingClientRect();
      const bodyFirst = document.querySelector(".ld-scroll-body")!.firstElementChild!.getBoundingClientRect();
      return { pageBg, posterZ, canvasZ, canvasW: canvas.width, headerTop: header.top, headerBottom: header.bottom, bodyFirstTop: bodyFirst.top };
    });
    expect(listingBg.pageBg).toBe("rgba(0, 0, 0, 0)");
    expect(listingBg.posterZ).toBeLessThan(listingBg.canvasZ);
    expect(listingBg.canvasW).toBeGreaterThan(0);
    expect(listingBg.headerTop).toBeGreaterThanOrEqual(64);
    expect(listingBg.headerTop).toBeLessThanOrEqual(80);
    expect(listingBg.bodyFirstTop).toBeGreaterThanOrEqual(listingBg.headerBottom - 2);

    for (const path of ["/store-explainer", "/sell", "/stores"]) {
      await page.goto(path, { waitUntil: "domcontentloaded" });
      expect(await page.locator("main").count(), `${path} has exactly one main landmark`).toBe(1);
    }

    // Store explainer and sell wizard wrappers are transparent.
    await page.goto("/store-explainer", { waitUntil: "domcontentloaded" });
    expect(await page.locator(".ss-page").evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgba(0, 0, 0, 0)");

    await signIn(page, "0799999999");
    await page.goto("/sell/listing", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".sl-page")).toBeVisible();
    expect(await page.locator(".sl-page").evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgba(0, 0, 0, 0)");
    expect(await page.locator("main").count()).toBe(1);
  });

  test("stores directory shows its heading below the fixed header and offers web store creation", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/stores", { waitUntil: "networkidle" }).catch(() => undefined);

    const titleTop = await page.locator("#stores-title").evaluate((el) => el.getBoundingClientRect().top);
    expect(titleTop).toBeGreaterThanOrEqual(66);

    const heroCta = page.getByRole("link", { name: "Open online store" });
    await expect(heroCta).toBeVisible();
    await expect(heroCta).toHaveAttribute("href", "/store-entry");

    const banner = page.locator(".appcta").last();
    await expect(banner).toContainText("Open your own online store");
    await expect(banner).not.toContainText("Explore this store in the app");
    await expect(banner.getByRole("link", { name: "Open your online store" })).toHaveAttribute("href", "/store-entry");

    await expectNoAxe(page, "stores directory");
  });

  test("homepage dock offers Browse, Open store and Sell on phones", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const dock = page.getByRole("navigation", { name: "Quick actions" });
    await expect(dock).toBeVisible();
    await expect(dock.getByRole("link", { name: /Browse marketplace/ })).toHaveAttribute("href", "/browse");
    await expect(dock.getByRole("link", { name: /Open store/ })).toHaveAttribute("href", "/store-entry");
    await expect(dock.getByRole("link", { name: /^Sell/ })).toHaveAttribute("href", "/sell");
    const fits = await dock.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return [...el.querySelectorAll("a")].every((a) => {
        const ar = a.getBoundingClientRect();
        return ar.left >= r.left - 1 && ar.right <= r.right + 1;
      });
    });
    expect(fits).toBe(true);
  });
});

test("following an internal link shows the route progress bar until the next page lands", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/", { waitUntil: "domcontentloaded" });

  // Hold the next route's response so the waiting state can be observed.
  await page.route("**/privacy*", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 900));
    await route.continue();
  });

  const progress = page.getByTestId("route-progress");
  await expect(progress).toHaveAttribute("data-phase", "idle");

  await page.locator('footer a[href="/privacy"]').first().click();
  await expect(progress).toHaveAttribute("data-phase", "loading", { timeout: 5000 });
  await expect(page).toHaveURL(/\/privacy$/);
  // Finishes and clears itself once the new route has committed.
  await expect(progress).toHaveAttribute("data-phase", "idle", { timeout: 5000 });
});

test("navigating to another page replays the page-enter animation on the new content", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const wrapper = page.locator(".page-transition").first();
  await expect(wrapper).toHaveCount(1);
  expect(await wrapper.evaluate((el) => getComputedStyle(el).animationName)).toMatch(
    /^page-(enter|fade)$/,
  );

  await page.locator('footer a[href="/privacy"]').first().click();
  await expect(page).toHaveURL(/\/privacy$/);
  // The root template remounts per navigation, so the new page's wrapper
  // starts the enter animation afresh rather than inheriting a finished one.
  await expect
    .poll(async () =>
      page.locator(".page-transition").first().evaluate((el) => {
        const animation = el.getAnimations()[0];
        if (!animation) return "none";
        const name = getComputedStyle(el).animationName;
        const elapsed = Number(animation.currentTime ?? Infinity);
        return `${name}:${elapsed < 480 ? "running" : "done"}`;
      }),
    )
    .toMatch(/^page-(enter|fade):running$/);
});

async function reviewScreenshot(page: Page, name: string, selector?: string) {
  const dir = process.env.BROKA_REVIEW_SCREENSHOTS;
  if (!dir) return;
  fs.mkdirSync(dir, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  if (selector) await page.locator(selector).screenshot({ path: path.join(dir, name) });
  else await page.screenshot({ path: path.join(dir, name) });
}

test("browse removes the entire statistics rectangle and puts search directly below the intro", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/browse", { waitUntil: "networkidle" });
  await expect(page.locator(".browse-hero .mk-hud")).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "Search marketplace" })).toBeVisible();
  const gap = await page.evaluate(() => {
    const intro = document.querySelector(".mk-hero-intro")!.getBoundingClientRect();
    const search = document.querySelector(".browse-v0-search-slot")!.getBoundingClientRect();
    return search.top - intro.bottom;
  });
  expect(gap).toBeLessThan(50);
  await expectNoAxe(page, "clean browse hero");
  await reviewScreenshot(page, "mobile-marketplace-clean.png");
});

test("category pages use one Filters pill plus removable active chips instead of stacked chip rows", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/browse/electronics", { waitUntil: "networkidle" });

  // The old stacked chip rows are gone; a single Filters pill opens the sheet.
  await expect(page.locator(".category-zone-controls")).toHaveCount(0);
  await expect(page.locator(".category-filter-chip")).toHaveCount(0);
  const trigger = page.getByTestId("category-filters-trigger");
  await expect(trigger).toBeVisible();
  await expect(trigger).toContainText("Filters");

  await trigger.click();
  const sheet = page.getByRole("dialog", { name: "Filters & sort" });
  await expect(sheet).toBeVisible();
  await sheet.getByRole("button", { name: "Used", exact: true }).click();
  await sheet.getByRole("button", { name: /View results/ }).click();

  await expect(page).toHaveURL(/condition=used/);
  const chip = page.getByTestId("active-filter-condition");
  await expect(chip).toBeVisible();
  await expect(chip).toContainText("Used");
  await expect(page.getByTestId("category-clear-filters")).toBeVisible();
  await expectNoAxe(page, "category filter bar with active chip");

  // A chip is a link that removes just that filter.
  await chip.click();
  await expect(page).not.toHaveURL(/condition=used/);
  await expect(page.getByTestId("active-filter-condition")).toHaveCount(0);
});

test("download page shows app previews, detailed direct-install steps and hides the release host", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/download", { waitUntil: "networkidle" });

  await expect(page.getByRole("heading", { level: 1 })).toContainText("Everything BROKA can do");
  const apk = page.getByTestId("download-apk");
  await expect(apk).toHaveAttribute("href", "/download/android");
  await expect(apk).toHaveAttribute("download", "broka-android.apk");

  // Each app-only feature has a preview card with its screenshot.
  for (const id of ["seller-dashboard", "store-dashboard", "calls"]) {
    const card = page.getByTestId(`dl-showcase-${id}`);
    await expect(card).toBeVisible();
    await expect(card.locator("img")).toHaveAttribute("src", `/assets/app-previews/${id === "calls" ? "app-chat-call" : id}.webp`);
  }

  // The install guide covers the unknown-source prompt and Play Protect by name.
  await expect(page.locator(".dl-install-step")).toHaveCount(5);
  await expect(page.locator(".dl-install-steps")).toContainText("Allow from this source");
  await expect(page.locator(".dl-install-steps")).toContainText("Play Protect");
  await expect(page.locator(".dl-install-steps")).toContainText("Install anyway");

  // The release host and repository are never exposed to visitors.
  const html = await page.content();
  expect(html.toLowerCase()).not.toContain("github");
  await expectNoAxe(page, "download page");
});

test("app preview page includes the Seller Dashboard, store dashboard and calling screens", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/app-preview", { waitUntil: "networkidle" });

  await expect(page.locator("#seller-dashboard")).toContainText("Seller Dashboard");
  await expect(page.locator("#store-dashboard")).toContainText("My Store dashboard");
  await expect(page.locator("#calls")).toContainText("Voice & video calls");
  await expect(page.locator("#calls img")).toHaveAttribute("src", "/assets/app-previews/app-chat-call.webp");
  await expect(page.locator("#more-in-the-app").getByRole("link", { name: /Download for Android/ })).toHaveAttribute("href", "/download");
});

test("signed-in footer, homepage and drawer prioritize posting a listing instead of signing up", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page);
  await page.goto("/browse", { waitUntil: "networkidle" });
  const footer = page.locator(".ftr");
  await expect(footer.locator(".ftr-cta-title")).toHaveText("Post a listing. Open your online store.");
  const links = footer.locator(".ftr-cta-actions a");
  await expect(links.nth(0)).toHaveText("Post a listing");
  await expect(links.nth(0)).toHaveAttribute("href", "/sell/listing");
  await expect(links.nth(1)).toHaveText("Open an online store");
  await expect(links.nth(1)).toHaveAttribute("href", "/store-entry");
  await expect(footer.getByRole("link", { name: /Create.*account/i })).toHaveCount(0);
  await reviewScreenshot(page, "mobile-signed-in-actions.png", ".ftr-cta");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.locator("#mobile-nav .mobile-nav-create")).toHaveText("Post a listing");
  await expect(page.locator("#mobile-nav .mobile-nav-create")).toHaveAttribute("href", "/sell/listing");
  await expect(page.locator("#mobile-nav .mobile-nav-signin")).toHaveText("Account");
  await page.getByRole("button", { name: "Close menu" }).click();
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.locator(".hp-hero-actions .btn-primary")).toHaveText(/Post a listing/);
  await expect(page.locator(".hp-hero-actions .btn-primary")).toHaveAttribute("href", "/sell/listing");
  // Signed-in desktop label is longer; it must still fit the header.
  for (const width of [981, 1024, 1100, 1180, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.locator(".hdr-cta")).toHaveText("Post a listing");
    const fit = await page.evaluate(() => ({
      right: document.querySelector(".hdr-actions")!.getBoundingClientRect().right,
      bound: document.querySelector(".hdr-inner")!.getBoundingClientRect().right,
    }));
    expect(fit.right, `signed-in header at ${width}`).toBeLessThanOrEqual(fit.bound + 1);
  }
});

test("enlarged sign-up card retains its phone margins and readable controls", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/account?mode=register", { waitUntil: "networkidle" });
  await expect(page.getByTestId("register-wizard")).toBeVisible();
  const metrics = await page.locator(".auth-card").evaluate((el) => ({
    width: el.getBoundingClientRect().width,
    padding: parseFloat(getComputedStyle(el).paddingLeft),
    tabFont: parseFloat(getComputedStyle(el.querySelector(".auth-tab")!).fontSize),
  }));
  expect(metrics.width).toBeGreaterThanOrEqual(365);
  expect(metrics.padding).toBe(18);
  expect(metrics.tabFont).toBeGreaterThanOrEqual(15.5);
  await expectNoAxe(page, "enlarged signup card");
  await reviewScreenshot(page, "mobile-signup-larger.png");
});


test("an unavailable session check never advertises a new account as if the user were signed out", async ({ page }) => {
  await page.route("**/api/auth/session", (route) => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ signed_in: false, error: { code: "API_UNREACHABLE" } }),
  }));
  await page.goto("/browse", { waitUntil: "networkidle" });
  await expect(page.locator(".ftr-cta-actions .btn-primary")).toHaveText("Post a listing");
  await expect(page.locator(".hdr-cta")).toHaveText("Post a listing");
});
