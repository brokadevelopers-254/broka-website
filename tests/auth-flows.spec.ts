import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const MOCK_API = "http://127.0.0.1:4011";
const APP_ORIGIN = "http://127.0.0.1:3011";
const CODE = "123456";

let phoneCounter = 0;
/** Fresh 10-digit Kenyan local number per test run so re-runs never 409. */
function uniqueLocalPhone(): string {
  phoneCounter += 1;
  const suffix = `${Date.now() % 1000000}${phoneCounter}`.slice(-7).padStart(7, "0");
  return `072${suffix}`;
}

function localToE164(local: string): string {
  return "+254" + local.replace(/^0+/, "");
}

const wizardNext = (page: Page) =>
  page.getByTestId("register-wizard").locator(".auth-nav-btns .auth-cta");

const errorBanner = (page: Page) => page.getByTestId("auth-error");

async function expectStep(page: Page, step: number, title: string) {
  await expect(page.getByTestId("register-wizard")).toHaveAttribute("data-step-key", String(step));
  await expect(page.locator(".auth-step-title")).toHaveText(title);
}

async function fillLoginPhone(page: Page, localDigits: string) {
  await page.getByRole("textbox", { name: "Phone number" }).fill(localDigits);
}

/** Upload a real JPEG screenshot through the camera modal's file input fallback. */
async function captureSelfieViaUpload(page: Page) {
  const jpeg = await page.screenshot({ type: "jpeg", clip: { x: 20, y: 120, width: 360, height: 360 } });
  await page.locator(".auth-selfie-card").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.locator('input[aria-label="Upload selfie image"]').setInputFiles({
    name: "selfie.jpg",
    mimeType: "image/jpeg",
    buffer: jpeg,
  });
  await expect(page.getByRole("button", { name: /Use (Photo|Anyway)/ })).toBeVisible();
  await page.getByRole("button", { name: /Use (Photo|Anyway)/ }).click();
  await expect(page.locator(".auth-selfie-ok")).toHaveText("Selfie captured ✓");
}

async function expectNoAxeAndNoOverflow(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"])
    .analyze();
  expect(
    violations.map((v) => ({
      screen: label,
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.map((n) => ({ target: n.target, summary: n.failureSummary })),
    })),
  ).toEqual([]);

  const dims = await page.evaluate(() => {
    const doc = {
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    };
    // Also check internal card containers: page-level overflow can be masked
    // by body overflow-x rules while children visibly poke past card borders.
    const cards = [...document.querySelectorAll<HTMLElement>(".auth-card, .selfie-stage, .account-profile-card")].map(
      (el) => {
        const r = el.getBoundingClientRect();
        const overflowsRight = [...el.querySelectorAll("*")]
          .filter((child): child is HTMLElement => child instanceof HTMLElement)
          .filter((child) => {
            const cs = getComputedStyle(child);
            if (cs.position === "fixed" || cs.pointerEvents === "none") return false;
            const cr = child.getBoundingClientRect();
            return cr.width > 4 && cr.right > r.right + 2;
          })
          .slice(0, 3)
          .map((c) => `${c.tagName}.${c.className}`);
        return { cls: el.className, overflowsRight };
      },
    );
    return { doc, cards };
  });
  expect(dims.doc.scroll, `${label} must not scroll horizontally`).toBeLessThanOrEqual(dims.doc.client);
  expect(dims.cards.map((c) => ({ cls: c.cls, overflowing: c.overflowsRight })).filter((c) => c.overflowing.length)).toEqual([]);
}

test.describe("signup flows (screen by screen)", () => {
  test("long-term business seller completes all 15 screens, camera selfie, legal gate and gets a secure session", async ({
    page,
    context,
    request,
  }) => {
    const phoneLocal = uniqueLocalPhone();
    const e164 = localToE164(phoneLocal);
    await page.goto("/account?mode=register");
    await expectStep(page, 1, "How will you use BROKA?");

    await page.getByTestId("account-type-seller").click();
    await expect(page.getByTestId("account-type-seller")).toHaveAttribute("aria-pressed", "true");
    await wizardNext(page).click();

    await expectStep(page, 2, "What kind of seller?");
    await page.getByTestId("seller-tier-long_term").click();
    await wizardNext(page).click();

    await expectStep(page, 3, "Phone");
    await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuemax", "15");
    await expect(page.locator(".auth-progress-meta")).toContainText("Step 3 of 15");

    // Validation on empty phone.
    await wizardNext(page).click();
    await expect(errorBanner(page)).toHaveText("Please enter a valid phone number");

    // Invalid digits-only input still rejected.
    await page.getByRole("textbox", { name: "Phone number" }).fill("123");
    await wizardNext(page).click();
    await expect(errorBanner(page)).toHaveText("Please enter a valid phone number");

    // Country picker switches to Uganda and back to Kenya.
    await page.getByRole("button", { name: /Select country \(currently Kenya/ }).click();
    await expect(page.getByRole("dialog", { name: "Select country" })).toBeVisible();
    await page.getByRole("button", { name: /Uganda \+256/ }).click();
    await expect(page.getByRole("button", { name: /Select country \(currently Uganda/ })).toBeVisible();
    await page.getByRole("button", { name: /Select country \(currently Uganda/ }).click();
    await page.getByRole("button", { name: /Kenya \+254/ }).click();

    await page.getByRole("textbox", { name: "Phone number" }).fill(phoneLocal);
    await wizardNext(page).click();

    await expectStep(page, 4, "Verify Code");
    await expect(page.locator(".auth-sent-label")).toHaveText(`Code sent to ${e164}`);
    await expect(page.locator(".auth-expiry")).toHaveText(/04:5\d|05:00/);
    await expect(page.getByText(/Resend code in 1:/)).toBeVisible();

    // Wrong 6-digit code auto-submits and surfaces API error.
    await page.locator(".auth-otp-input").fill("999999");
    await expect(errorBanner(page)).toHaveText("That code is incorrect or has expired.");
    await expectStep(page, 4, "Verify Code");

    // Correct code auto-submits on the 6th digit without clicking Verify.
    await page.locator(".auth-otp-input").fill(CODE);
    await expectStep(page, 5, "Your Name");

    await wizardNext(page).click();
    await expect(errorBanner(page)).toHaveText("Please enter your official name");
    await page.getByLabel("Official Name").fill("Zawadi Muthoni");
    await wizardNext(page).click();

    await expectStep(page, 6, "Preferred Name");
    await page.getByLabel("Preferred Name (optional)").fill("Zee");
    await wizardNext(page).click();

    await expectStep(page, 7, "Email");
    await page.getByLabel("Email (optional)").fill("bad-address");
    await wizardNext(page).click();
    await expect(errorBanner(page)).toHaveText("Please enter a valid email address");

    await page.getByLabel("Email (optional)").fill("zawadi@example.com");
    await expect(wizardNext(page)).toContainText("Send Code");
    await wizardNext(page).click();

    // Email code phase: verify 'Use a different email' returns to address entry.
    await expectStep(page, 7, "Verify Email");
    await expect(page.locator(".auth-sent-label")).toHaveText("Code sent to zawadi@example.com");
    await page.getByRole("button", { name: "Use a different email" }).click();
    await expectStep(page, 7, "Email");
    await expect(page.getByLabel("Email (optional)")).toHaveValue("zawadi@example.com");
    await wizardNext(page).click();
    await expectStep(page, 7, "Verify Email");
    await page.locator(".auth-otp-input").fill(CODE);
    await expectStep(page, 8, "Password");

    await page.getByLabel("Password", { exact: true }).fill("SecurePass9");
    await page.getByLabel("Confirm Password", { exact: true }).fill("SecurePass8");
    await wizardNext(page).click();
    await expect(errorBanner(page)).toHaveText("Both passwords must match");

    // Eye toggle reveals password briefly.
    await page.getByRole("button", { name: "Show password", exact: true }).click();
    await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Hide password", exact: true }).click();

    await page.getByLabel("Confirm Password", { exact: true }).fill("SecurePass9");
    await wizardNext(page).click();

    await expectStep(page, 9, "Business Name");
    await wizardNext(page).click();
    await expect(errorBanner(page)).toHaveText("Please enter your business name");
    await page.getByLabel("Business name").fill("Zawadi Tech Hub");
    await wizardNext(page).click();

    await expectStep(page, 10, "What You Sell");
    // Multi-select: Electronics starts selected, add Wholesale and Other.
    await expect(page.getByTestId("biz-category-Electronics")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("biz-category-Electronics").click();
    await wizardNext(page).click();
    await expect(errorBanner(page)).toHaveText("Select at least one category for what you sell");
    await page.getByTestId("biz-category-Electronics").click();
    await page.getByTestId("biz-category-Wholesale").click();
    await expect(page.getByTestId("biz-category-Wholesale")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("biz-category-Other").click();
    await wizardNext(page).click();
    await expect(errorBanner(page)).toHaveText("Describe what you sell in the Other category");
    await page.getByLabel("Describe what you sell").fill("Solar kits");
    if (process.env.BROKA_REVIEW_SCREENSHOTS) {
      fs.mkdirSync(process.env.BROKA_REVIEW_SCREENSHOTS, { recursive: true });
      await page.screenshot({ path: path.join(process.env.BROKA_REVIEW_SCREENSHOTS, "mobile-business-categories.png") });
    }
    await wizardNext(page).click();

    await expectStep(page, 11, "Location");
    await page.getByLabel("Immediate location").fill("Kisumu CBD, Oginga Odinga St");
    await wizardNext(page).click();

    await expectStep(page, 12, "About the Business");
    await expect(wizardNext(page)).toContainText("Skip");
    await page.getByLabel("Describe your business (optional)").fill("Solar kits, inverters and after-sales support across Kisumu.");
    await wizardNext(page).click();

    await expectStep(page, 13, "Your Business Name");
    await expect(page.locator(".auth-biz-preview-name")).toHaveText(
      "Zawadi Tech Hub · Electronics, Wholesale, Solar kits · Kisumu CBD, Oginga Odinga St",
    );
    // Tap-to-edit jumps back to that field.
    await page.locator(".auth-biz-edit-row").filter({ hasText: "Location" }).click();
    await expectStep(page, 11, "Location");
    await expect(page.getByLabel("Immediate location")).toHaveValue("Kisumu CBD, Oginga Odinga St");
    await wizardNext(page).click();
    await expectStep(page, 12, "About the Business");
    await wizardNext(page).click();
    await expectStep(page, 13, "Your Business Name");
    await expect(wizardNext(page)).toContainText("Looks right");
    await wizardNext(page).click();

    await expectStep(page, 14, "Your Photo");
    await wizardNext(page).click();
    await expect(errorBanner(page)).toHaveText("Please take a selfie to continue");

    // Live camera modal (Chromium fake media stream).
    await page.locator(".auth-selfie-card").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Take a quick selfie" })).toBeVisible();
    await expect(dialog.locator(".selfie-coach")).toHaveAttribute("data-lighting-level", /good|bright|dim/);
    await page.getByRole("button", { name: "Take selfie" }).click();
    await expect(page.getByRole("button", { name: /Use (Photo|Anyway)/ })).toBeVisible();
    await page.getByRole("button", { name: /Use (Photo|Anyway)/ }).click();
    await expect(page.locator(".auth-selfie-ok")).toHaveText("Selfie captured ✓");
    await wizardNext(page).click();

    await expectStep(page, 16, "Confirm");
    await expect(page.locator(".auth-summary-name")).toHaveText("Zawadi Muthoni");
    await expect(page.locator(".auth-summary-nick")).toHaveText("aka Zee");
    await expect(page.locator(".auth-summary-lines")).toContainText(e164);
    await expect(page.locator(".auth-summary-lines")).toContainText("zawadi@example.com");

    const activate = page.getByTestId("signup-activate");
    await expect(activate).toBeDisabled();
    await page.locator(".auth-cta-wrap").click();
    await expect(page.getByTestId("signup-legal-error")).toHaveText(
      "Confirm all three declarations to create your account.",
    );

    await page.locator("#signup-age").check();
    await expect(activate).toBeDisabled();
    await page.locator("#signup-terms").check();
    await expect(activate).toBeDisabled();
    await page.locator("#signup-privacy").check();
    await expect(activate).toBeEnabled();
    await expect(page.getByTestId("signup-legal-error")).toHaveCount(0);
    await activate.click();

    // Signed-in hub with welcome banner, business chip and served avatar image.
    await expect(page.getByTestId("signed-in-hub")).toBeVisible();
    await expect(page.getByTestId("account-created-banner")).toContainText("Account created — welcome to BROKA, Zee!");
    await expect(page.locator(".account-biz-chip")).toHaveText("Zawadi Tech Hub · Electronics, Wholesale, Solar kits · Kisumu CBD, Oginga Odinga St");
    const avatar = page.locator(".account-profile-avatar img");
    await expect(avatar).toHaveAttribute("src", /\/media\/avatar-/);
    await expect.poll(() => avatar.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

    // Tokens live only in httpOnly cookies, never readable by page JavaScript.
    const cookies = await context.cookies(APP_ORIGIN);
    const at = cookies.find((c) => c.name === "broka_at");
    const rt = cookies.find((c) => c.name === "broka_rt");
    expect(at?.httpOnly).toBe(true);
    expect(rt?.httpOnly).toBe(true);
    expect(at?.sameSite).toBe("Lax");
    const jsCookies = await page.evaluate(() => document.cookie);
    expect(jsCookies).not.toContain("broka_at");
    expect(jsCookies).not.toContain("broka_rt");

    // Backend received exact tokens, tier, category and current legal versions.
    const mockState = await (await request.get(`${MOCK_API}/__test/state`)).json();
    const reg = mockState.registrations.find((r: { phone?: string }) => r.phone === e164);
    expect(reg).toBeTruthy();
    expect(reg.phone_verify_token).toMatch(/^pvt_/);
    expect(reg.email_verify_token).toMatch(/^evt_/);
    expect(reg.account_type).toBe("buyer_seller");
    expect(reg.seller_tier).toBe("long_term");
    expect(reg.business_category).toBe("Electronics, Wholesale, Solar kits");
    expect(reg.profile_photo).toMatch(/^data:image\/jpeg;base64,/);
    expect(reg.legal_acceptance).toEqual({
      age_confirmed: true,
      terms_accepted: true,
      privacy_acknowledged: true,
      terms_version: "2026-12-21",
      privacy_version: "unpublished",
    });

    // Session survives a reload; an expired access token is renewed transparently.
    await page.reload();
    await expect(page.getByTestId("signed-in-hub")).toBeVisible();
    await request.post(`${MOCK_API}/__test/expire-access`, { data: { phone: e164 } });
    const renewed = await page.evaluate(() =>
      fetch("/api/auth/session", { cache: "no-store" }).then((r) => r.json()),
    );
    expect(renewed.signed_in).toBe(true);
    expect(renewed.user.phone).toBe(e164);

    // Sign-out revokes the refresh token upstream and clears cookies.
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByTestId("login-form")).toBeVisible();
    const afterSignOut = await page.evaluate(() =>
      fetch("/api/auth/session", { cache: "no-store" }).then((r) => r.json()),
    );
    expect(afterSignOut.signed_in).toBe(false);
  });

  test("phone OTP cannot be skipped and Back from Name returns to Verify", async ({ page }) => {
    const phoneLocal = uniqueLocalPhone();
    await page.goto("/account?mode=register");
    await expect(page.getByTestId("account-type-buyer")).toHaveAttribute("aria-pressed", "true");
    await wizardNext(page).click();

    await expectStep(page, 3, "Phone");
    await expect(page.locator(".auth-progress-dots")).toHaveAttribute("aria-label", "Step 2 of 9");
    await page.getByRole("textbox", { name: "Phone number" }).fill(phoneLocal);
    await expect(page.getByRole("button", { name: "Skip for now — verify later" })).toHaveCount(0);
    await wizardNext(page).click();
    await expectStep(page, 4, "Verify Code");
    await expect(page.getByRole("button", { name: "Skip for now — verify later" })).toHaveCount(0);
    await page.locator(".auth-otp-input").fill(CODE);

    await expectStep(page, 5, "Your Name");
    await page.getByRole("button", { name: "Back" }).click();
    // OTP was completed, so Back returns to the Verify step.
    await expectStep(page, 4, "Verify Code");
    await expect(page.locator(".auth-otp-input")).toHaveValue("");
    await expect(page.getByRole("button", { name: "Skip for now — verify later" })).toHaveCount(0);
  });

  test("buyer goes straight from Password to Selfie and registers with a verified phone", async ({
    page,
    request,
  }) => {
    const phoneLocal = uniqueLocalPhone();
    await page.goto("/account?mode=register");
    await wizardNext(page).click();
    await expectStep(page, 3, "Phone");
    await page.getByRole("textbox", { name: "Phone number" }).fill(phoneLocal);
    await wizardNext(page).click();
    await expectStep(page, 4, "Verify Code");
    await page.locator(".auth-otp-input").fill(CODE);
    await expectStep(page, 5, "Your Name");
    await page.getByLabel("Official Name").fill("Nadia Hassan");
    await wizardNext(page).click();

    await expectStep(page, 6, "Preferred Name");
    await page.getByRole("button", { name: "Skip — use my official name" }).click();

    await expectStep(page, 7, "Email");
    await expect(wizardNext(page)).toContainText("Skip");
    await wizardNext(page).click();

    await expectStep(page, 8, "Password");
    await page.getByLabel("Password", { exact: true }).fill("123");
    await wizardNext(page).click();
    await expect(errorBanner(page)).toHaveText("Password must be at least 6 characters");
    await page.getByLabel("Password", { exact: true }).fill("BuyerPass7");
    await page.getByLabel("Confirm Password", { exact: true }).fill("BuyerPass7");
    await wizardNext(page).click();

    // Buyer has no business screens (9-13) and no biometrics screen (15).
    await expectStep(page, 14, "Your Photo");
    await captureSelfieViaUpload(page);
    await wizardNext(page).click();

    await expectStep(page, 16, "Confirm");
    for (const id of ["#signup-age", "#signup-terms", "#signup-privacy"]) await page.locator(id).check();
    await page.getByTestId("signup-activate").click();

    await expect(page.getByTestId("signed-in-hub")).toBeVisible();
    await expect(page.getByTestId("account-created-banner")).toContainText("Your session is synced with the BROKA app.");
    await expect(page.locator(".ftr-cta-actions .btn-primary")).toHaveText("Post a listing");
    await expect(page.locator(".ftr-cta-actions .btn-primary")).toHaveAttribute("href", "/sell/listing");
    await expect(page.locator(".account-badge").first()).toContainText("Buyer account");
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page.getByTestId("login-form")).toBeVisible();
    await expect(page.locator(".ftr-cta-actions .btn-primary")).toHaveText("Create your account");

    const mockState = await (await request.get(`${MOCK_API}/__test/state`)).json();
    const reg = mockState.registrations.find((r: { phone?: string }) => r.phone === localToE164(phoneLocal));
    expect(reg).toBeTruthy();
    expect(reg.phone_verify_token).toBeTruthy();
    expect(reg.email).toBeUndefined();
    expect(reg.seller_tier).toBeUndefined();
    expect(reg.business_name).toBeUndefined();
  });

  test("short-term seller skips business screens and sends seller_tier short_term", async ({ page, request }) => {
    const phoneLocal = uniqueLocalPhone();
    await page.goto("/account?mode=register");
    await page.getByTestId("account-type-seller").click();
    await wizardNext(page).click();
    await expectStep(page, 2, "What kind of seller?");
    await page.getByTestId("seller-tier-short_term").click();
    await wizardNext(page).click();

    await expectStep(page, 3, "Phone");
    await page.getByRole("textbox", { name: "Phone number" }).fill(phoneLocal);
    await wizardNext(page).click();
    await expectStep(page, 4, "Verify Code");
    await page.locator(".auth-otp-input").fill(CODE);

    await expectStep(page, 5, "Your Name");
    await page.getByLabel("Official Name").fill("Kofi Mensah");
    await wizardNext(page).click();
    await expectStep(page, 6, "Preferred Name");
    await wizardNext(page).click();
    await expectStep(page, 7, "Email");
    // Skip from Email code phase too.
    await page.getByLabel("Email (optional)").fill("kofi-ops@example.com");
    await wizardNext(page).click();
    await expectStep(page, 7, "Verify Email");
    await page.getByRole("button", { name: "Skip for now — add it later" }).click();

    await expectStep(page, 8, "Password");
    await page.getByLabel("Password", { exact: true }).fill("ShortTier1");
    await page.getByLabel("Confirm Password", { exact: true }).fill("ShortTier1");
    await wizardNext(page).click();

    await expectStep(page, 14, "Your Photo");
    await captureSelfieViaUpload(page);
    await wizardNext(page).click();
    for (const id of ["#signup-age", "#signup-terms", "#signup-privacy"]) await page.locator(id).check();
    await page.getByTestId("signup-activate").click();

    await expect(page.getByTestId("signed-in-hub")).toBeVisible();
    await expect(page.getByTestId("signed-in-hub")).toContainText("Individual seller");

    const mockState = await (await request.get(`${MOCK_API}/__test/state`)).json();
    const reg = mockState.registrations.find((r: { phone?: string }) => r.phone === localToE164(phoneLocal));
    expect(reg.seller_tier).toBe("short_term");
    expect(reg.business_name).toBeUndefined();
  });

  test("already-registered phone shows 409 error and conflict button switches to Login with number kept", async ({
    page,
  }) => {
    await page.goto("/account?mode=register");
    await wizardNext(page).click();
    await expectStep(page, 3, "Phone");
    await page.getByRole("textbox", { name: "Phone number" }).fill("0700000001");
    await wizardNext(page).click();

    await expect(errorBanner(page)).toHaveText("This phone number is already registered");
    await page.getByRole("button", { name: /Already registered\? Sign in with this number instead/ }).click();
    await expect(page.getByTestId("login-form")).toBeVisible();
    await expect(page.locator(".auth-welcome-title")).toHaveText("Welcome back");
    await expect(page.getByRole("textbox", { name: "Phone number" })).toHaveValue("0700000001");
  });

  test("email 409 conflict is surfaced on the Email step", async ({ page }) => {
    await page.goto("/account?mode=register");
    await wizardNext(page).click();
    await page.getByRole("textbox", { name: "Phone number" }).fill("0733998877");
    await wizardNext(page).click();
    await expectStep(page, 4, "Verify Code");
    await page.locator(".auth-otp-input").fill(CODE);
    await page.getByLabel("Official Name").fill("Email Clash");
    await wizardNext(page).click();
    await wizardNext(page).click(); // Preferred continue
    await expectStep(page, 7, "Email");
    await page.getByLabel("Email (optional)").fill("amina@example.com");
    await wizardNext(page).click();
    await expect(errorBanner(page)).toHaveText("This email is already registered");
    await expectStep(page, 7, "Email");
  });
});

test.describe("login, redirects and password reset", () => {
  test("wrong password shows exact 401 message, correct password signs in and resumes safe next path", async ({
    page,
  }) => {
    await page.goto("/account");
    await expect(page.getByTestId("login-form")).toBeVisible();
    await fillLoginPhone(page, "0700000001");
    await page.getByLabel("Password", { exact: true }).fill("WrongPass");
    await page.getByRole("button", { name: /Enter BROKA/ }).click();
    await expect(errorBanner(page)).toHaveText("Invalid phone number or password");

    await page.goto("/account?next=%2Fsell%2Flisting");
    await fillLoginPhone(page, "0700000001");
    await page.getByLabel("Password", { exact: true }).fill("Secret123");
    await page.getByRole("button", { name: /Enter BROKA/ }).click();
    await expect(page).toHaveURL(/\/sell\/listing$/);
  });

  test("unsafe next URLs are never used as post-login redirects", async ({ page }) => {
    for (const unsafe of ["https://evil.com", "//evil.com", "javascript:alert(1)"]) {
      await page.goto(`/account?next=${encodeURIComponent(unsafe)}`);
      await fillLoginPhone(page, "0700000001");
      await page.getByLabel("Password", { exact: true }).fill("Secret123");
      await page.getByRole("button", { name: /Enter BROKA/ }).click();
      await expect(page.getByTestId("signed-in-hub")).toBeVisible();
      expect(new URL(page.url()).origin).toBe(APP_ORIGIN);
      expect(new URL(page.url()).pathname).toBe("/account");
      await page.getByRole("button", { name: "Sign out" }).click();
      await expect(page.getByTestId("login-form")).toBeVisible();
    }
  });

  test("/login and /signup routes redirect into the unified account flow", async ({ page }) => {
    await page.goto("/login");
    await expect(page).toHaveURL(/\/account\?.*mode=login/);
    await expect(page.getByTestId("login-form")).toBeVisible();

    await page.goto("/signup");
    await expect(page).toHaveURL(/\/account\?.*mode=register/);
    await expect(page.getByTestId("register-wizard")).toBeVisible();
  });

  test("forgot-password flow validates codes and passwords, signs in on reset and revokes old password", async ({
    page,
    request,
  }) => {
    await page.goto("/account");
    await fillLoginPhone(page, "0700000099");
    await page.getByRole("button", { name: "Forgot password?" }).click();

    const reset = page.getByTestId("password-reset");
    await expect(reset).toBeVisible();
    await expect(reset).toHaveAttribute("data-reset-step", "0");
    await expect(page.locator(".auth-step-title")).toHaveText("Reset your password");
    await expect(page.getByRole("textbox", { name: "Phone number" })).toHaveValue("700000099");

    // Close and reopen keeps flow cancellable.
    await page.getByRole("button", { name: "Close password reset" }).click();
    await expect(page.getByTestId("login-form")).toBeVisible();
    await page.getByRole("button", { name: "Forgot password?" }).click();

    await page.getByRole("button", { name: "Send code" }).click();
    await expect(reset).toHaveAttribute("data-reset-step", "1");
    await expect(page.locator(".auth-step-title")).toHaveText("Enter the code");
    await expect(page.locator(".auth-sent-label")).toHaveText("Code sent to +254700000099");

    await page.locator(".auth-otp-input").fill("000000");
    await expect(errorBanner(page)).toHaveText("That code is incorrect or has expired.");
    await page.locator(".auth-otp-input").fill(CODE);
    await expect(reset).toHaveAttribute("data-reset-step", "2");
    await expect(page.locator(".auth-step-title")).toHaveText("Choose a new password");

    await page.getByLabel("New password", { exact: true }).fill("NewSecret456");
    await page.getByLabel("Confirm new password", { exact: true }).fill("Different1");
    await page.getByRole("button", { name: /Save password/ }).click();
    await expect(errorBanner(page)).toHaveText("Both passwords must match");

    await page.getByLabel("Confirm new password", { exact: true }).fill("NewSecret456");
    await page.getByRole("button", { name: /Save password/ }).click();

    await expect(reset).toHaveAttribute("data-reset-step", "3");
    await expect(page.getByTestId("reset-done")).toContainText(
      "You're signed in with your new password. Any other phone that was signed in to your account has been signed out.",
    );
    await page.getByRole("button", { name: /Continue/ }).last().click();
    await expect(page.getByTestId("signed-in-hub")).toBeVisible();
    await expect(page.getByTestId("signed-in-hub")).toContainText("Brian Otieno");

    // Old password rejected upstream, new password works, tokens never returned to JS.
    const oldRes = await request.post("/api/auth/login", {
      headers: { "X-Broka-Web": "1" },
      data: { phone: "+254700000099", password: "OldPass123" },
    });
    expect(oldRes.status()).toBe(401);
    const newRes = await request.post("/api/auth/login", {
      headers: { "X-Broka-Web": "1" },
      data: { phone: "+254700000099", password: "NewSecret456" },
    });
    expect(newRes.status()).toBe(200);
    const newBody = await newRes.text();
    expect(newBody).not.toContain("access_token");
    expect(newBody).not.toContain("refresh_token");
  });

  test("forgot password for an unregistered number shows backend 404 message", async ({ page }) => {
    await page.goto("/account");
    await page.getByRole("button", { name: "Forgot password?" }).click();
    await page.getByRole("textbox", { name: "Phone number" }).fill("0799000000");
    await page.getByRole("button", { name: "Send code" }).click();
    await expect(errorBanner(page)).toHaveText("No BROKA account uses this number.");
    await expect(page.getByTestId("password-reset")).toHaveAttribute("data-reset-step", "0");
  });
});

test.describe("API proxy security and token refresh rotation", () => {
  test("state-changing routes require X-Broka-Web and same-origin fetch metadata", async ({ request }) => {
    const noHeader = await request.post("/api/auth/login", {
      data: { phone: "+254700000001", password: "Secret123" },
    });
    expect(noHeader.status()).toBe(403);

    const crossSiteHeader = await request.post(
      "/api/auth/login",
      {
        headers: { "X-Broka-Web": "1", "Sec-Fetch-Site": "cross-site" },
        data: { phone: "+254700000001", password: "Secret123" },
      },
    );
    expect(crossSiteHeader.status()).toBe(403);

    const ok = await request.post("/api/auth/login", {
      headers: { "X-Broka-Web": "1", "Sec-Fetch-Site": "same-origin" },
      data: { phone: "+254700000001", password: "Secret123" },
    });
    expect(ok.status()).toBe(200);
    expect(ok.headers()["cache-control"]).toContain("no-store");
    const body = await ok.json();
    expect(body.signed_in).toBe(true);
    expect(JSON.stringify(body)).not.toContain("access_token");
    expect(JSON.stringify(body)).not.toContain("refresh_token");
  });

  test("HTTPS requests via reverse proxy get Secure httpOnly cookies", async ({ request }) => {
    const res = await request.post("/api/auth/login", {
      headers: { "X-Broka-Web": "1", "x-forwarded-proto": "https" },
      data: { phone: "+254700000001", password: "Secret123" },
    });
    expect(res.status()).toBe(200);
    const setCookies = res
      .headersArray()
      .filter((h) => h.name.toLowerCase() === "set-cookie")
      .map((h) => h.value);
    const at = setCookies.find((line) => line.startsWith("broka_at="));
    expect(at).toBeDefined();
    expect(at).toContain("HttpOnly");
    expect(at?.toLowerCase()).toContain("secure");
  });

  test("unauthenticated profile patch is refused and session reports signed_out", async ({ request }) => {
    const session = await request.get("/api/auth/session");
    expect(session.status()).toBe(200);
    expect((await session.json()).signed_in).toBe(false);

    const patch = await request.patch("/api/auth/profile", {
      headers: { "X-Broka-Web": "1" },
      data: { nickname: "Nope" },
    });
    expect(patch.status()).toBe(401);
  });

  test("rotated refresh tokens from the API are written back to cookies on renewal", async ({ page, context, request }) => {
    await page.goto("/account");
    await page.getByRole("textbox", { name: "Phone number" }).fill("0700000001");
    await page.getByLabel("Password", { exact: true }).fill("Secret123");
    await page.getByRole("button", { name: /Enter BROKA/ }).click();
    await expect(page.getByTestId("signed-in-hub")).toBeVisible();

    const beforeRt = (await context.cookies(APP_ORIGIN)).find((c) => c.name === "broka_rt")?.value;
    expect(beforeRt).toBeTruthy();

    await request.post(`${MOCK_API}/__test/expire-access`, { data: { phone: "+254700000001" } });
    await request.post(`${MOCK_API}/__test/rotate-next-refresh`, { data: { phone: "+254700000001" } });

    // SSR can't read an expired access token, so it renders sign-in first and
    // the client session sync renews via the refresh token (also rotating it).
    await page.reload();
    await expect(page.getByTestId("signed-in-hub")).toBeVisible();

    const afterRt = (await context.cookies(APP_ORIGIN)).find((c) => c.name === "broka_rt")?.value;
    expect(afterRt).toBeTruthy();
    expect(afterRt).not.toBe(beforeRt);
  });
});

test.describe("header integration and accessibility across viewports", () => {
  test("header keeps mobile search and burger intact at 375px and exposes Account link", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");
    await expect(page.locator(".hdr-status")).toHaveText("In development");
    for (const sel of [".hdr-search", ".hdr-burger"]) {
      const target = page.locator(sel).first();
      await expect(target).toBeVisible();
      const box = await target.boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);

    await page.getByRole("button", { name: "Open menu" }).click();
    await page.locator("#mobile-nav").getByRole("link", { name: "Sign in / Account" }).click();
    await expect(page).toHaveURL(/\/account/);

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/");
    await expect(page.locator("a.hdr-account")).toHaveAttribute("href", "/account");
  });

  for (const viewport of [
    { name: "mobile", width: 375, height: 812 },
    { name: "tablet", width: 768, height: 1024 },
    { name: "desktop", width: 1280, height: 900 },
  ]) {
    test(`zero axe violations and no horizontal overflow across auth screens at ${viewport.name}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.emulateMedia({ reducedMotion: "reduce" });

      await page.goto("/account");
      await expect(page.getByTestId("login-form")).toBeVisible();
      await expectNoAxeAndNoOverflow(page, "login");

      await page.getByRole("button", { name: "Forgot password?" }).click();
      await expect(page.getByTestId("password-reset")).toBeVisible();
      await expectNoAxeAndNoOverflow(page, "password reset");

      await page.goto("/account?mode=register");
      await expect(page.getByTestId("register-wizard")).toBeVisible();
      await expectNoAxeAndNoOverflow(page, "register account type");

      await wizardNext(page).click();
      await expectStep(page, 3, "Phone");
      await page.getByRole("button", { name: /Select country/ }).click();
      await expect(page.getByRole("dialog", { name: "Select country" })).toBeVisible();
      await expectNoAxeAndNoOverflow(page, "country picker open");
      await page.keyboard.press("Escape");

      const phoneLocal = uniqueLocalPhone();
      await page.getByRole("textbox", { name: "Phone number" }).fill(phoneLocal);
      await wizardNext(page).click();
      await expectStep(page, 4, "Verify Code");
      await expectNoAxeAndNoOverflow(page, "otp verify");

      await page.locator(".auth-otp-input").fill(CODE);
      await expectStep(page, 5, "Your Name");
      await page.getByLabel("Official Name").fill(`A11y ${viewport.name}`);
      await wizardNext(page).click();
      await expectStep(page, 6, "Preferred Name");
      await page.getByLabel("Preferred Name (optional)").fill("AxeCheck");
      await wizardNext(page).click();
      await expectStep(page, 7, "Email");
      await wizardNext(page).click();
      await expectStep(page, 8, "Password");
      await expectNoAxeAndNoOverflow(page, "password step");
      await page.getByLabel("Password", { exact: true }).fill("AxePass123");
      await page.getByLabel("Confirm Password", { exact: true }).fill("AxePass123");
      await wizardNext(page).click();

      await expectStep(page, 14, "Your Photo");
      await page.locator(".auth-selfie-card").click();
      await expect(page.getByRole("dialog").getByRole("heading", { name: "Take a quick selfie" })).toBeVisible();
      await expectNoAxeAndNoOverflow(page, "selfie camera live");
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);

      await captureSelfieViaUpload(page);
      await wizardNext(page).click();
      await expectStep(page, 16, "Confirm");
      await expectNoAxeAndNoOverflow(page, "confirm legal unchecked");
      for (const id of ["#signup-age", "#signup-terms", "#signup-privacy"]) await page.locator(id).check();
      await page.getByTestId("signup-activate").click();
      await expect(page.getByTestId("signed-in-hub")).toBeVisible();
      await expectNoAxeAndNoOverflow(page, "signed-in hub");
    });
  }
});

async function reachProfilePhoto(page: Page) {
  await page.goto("/account?mode=register");
  await wizardNext(page).click();
  await page.getByRole("textbox", { name: "Phone number" }).fill(uniqueLocalPhone());
  await wizardNext(page).click();
  await expectStep(page, 4, "Verify Code");
  await page.locator(".auth-otp-input").fill(CODE);
  await expectStep(page, 5, "Your Name");
  await page.getByLabel("Official Name").fill("Camera Test");
  await wizardNext(page).click();
  await page.getByRole("button", { name: "Skip — use my official name" }).click();
  await wizardNext(page).click();
  await page.getByLabel("Password", { exact: true }).fill("CameraPass7");
  await page.getByLabel("Confirm Password", { exact: true }).fill("CameraPass7");
  await wizardNext(page).click();
  await expectStep(page, 14, "Your Photo");
}

for (const viewport of [{ width: 390, height: 740 }, { width: 375, height: 600 }]) {
  test(`selfie camera has an undimmed whole-frame preview and reachable controls at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await reachProfilePhoto(page);
    await expect(page.locator(".auth-selfie-sub")).toContainText("Use your front camera, or choose a photo");
    await page.locator(".auth-selfie-card").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Take a quick selfie" })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Take selfie", exact: true })).toBeEnabled();
    const layout = await dialog.evaluate((el) => {
      const media = el.querySelector("video")!;
      const frame = el.querySelector(".selfie-camera-frame")!.getBoundingClientRect();
      const title = el.querySelector(".selfie-instructions")!.getBoundingClientRect();
      const controls = el.querySelector(".selfie-bottom-ui")!.getBoundingClientRect();
      const style = getComputedStyle(media);
      return { fit: style.objectFit, opacity: style.opacity, filter: style.filter,
        frameTop: frame.top, frameBottom: frame.bottom, titleBottom: title.bottom,
        controlsTop: controls.top, controlsBottom: controls.bottom, viewport: window.innerHeight,
        masks: el.querySelectorAll("mask, .selfie-scrim-top, .selfie-scrim-bottom").length };
    });
    expect(layout.fit).toBe("contain");
    expect(layout.opacity).toBe("1");
    expect(layout.filter).toBe("none");
    expect(layout.masks).toBe(0);
    expect(layout.frameTop).toBeGreaterThan(layout.titleBottom);
    expect(layout.controlsTop).toBeGreaterThan(layout.frameBottom);
    expect(layout.controlsBottom).toBeLessThanOrEqual(layout.viewport);
    await expectNoAxeAndNoOverflow(page, "new selfie camera");
    if (process.env.BROKA_REVIEW_SCREENSHOTS && viewport.width === 390) {
      fs.mkdirSync(process.env.BROKA_REVIEW_SCREENSHOTS, { recursive: true });
      await page.screenshot({ path: path.join(process.env.BROKA_REVIEW_SCREENSHOTS, "mobile-selfie-camera-simulated.png") });
    }
    await page.getByRole("button", { name: "Take selfie", exact: true }).click();
    await expect(dialog.getByRole("button", { name: /Use (Photo|Anyway)/ })).toBeVisible();
    await expectNoAxeAndNoOverflow(page, "new selfie preview");
    await page.getByRole("button", { name: /Use (Photo|Anyway)/ }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator(".auth-selfie-ok")).toBeVisible();
    await expect(page.locator(".auth-selfie-card")).toBeFocused();
  });
}

test("camera permission denial offers retry or photo selection and restores focus on close", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("Permission denied", "NotAllowedError"); };
  });
  await reachProfilePhoto(page);
  await page.locator(".auth-selfie-card").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Camera access was blocked");
  await expect(dialog.getByRole("button", { name: "Try Again" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Choose a photo" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.locator(".auth-selfie-card")).toBeFocused();
});


test("a dark preview gives gentle advice without disabling capture", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 480; canvas.height = 640;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "rgb(10, 10, 10)";
      ctx.fillRect(0, 0, 480, 640);
      return canvas.captureStream(20);
    };
  });
  await page.setViewportSize({ width: 390, height: 740 });
  await reachProfilePhoto(page);
  await page.locator(".auth-selfie-card").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator(".selfie-coach")).toHaveAttribute("data-lighting-level", "veryDark");
  await expect(dialog).not.toContainText("Too dark to see you");
  await expect(dialog.locator(".selfie-coach-title")).toHaveText("Try facing a light");
  await expect(dialog.getByRole("button", { name: "Take selfie", exact: true })).toBeEnabled();
  await dialog.getByRole("button", { name: "Take selfie", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Use Anyway" })).toBeVisible();
});

test("closing while camera permission is pending stops a late-arriving stream", async ({ page }) => {
  await page.addInitScript(() => {
    const getMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      const stream = await getMedia(constraints);
      (window as Window & { __selfieTrack?: MediaStreamTrack }).__selfieTrack = stream.getTracks()[0];
      await new Promise((resolve) => setTimeout(resolve, 500));
      return stream;
    };
  });
  await reachProfilePhoto(page);
  await page.locator(".auth-selfie-card").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Close selfie camera" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() =>
    (window as Window & { __selfieTrack?: MediaStreamTrack }).__selfieTrack?.readyState,
  )).toBe("ended");
});
