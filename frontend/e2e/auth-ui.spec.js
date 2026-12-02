import { test, expect } from "@playwright/test";

async function anonymousSession(page) {
  await page.route("**/sanctum/csrf-cookie", (route) => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/auth/me", (route) => route.fulfill({ status: 401, json: { message: "Unauthenticated." } }));
}

for (const width of [390, 1440]) {
  for (const mode of ["login", "register"]) {
    test(`${mode} form remains clear and usable at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: width < 500 ? 844 : 1000 });
      await anonymousSession(page);
      await page.goto(`/${mode}`);
      await expect(page).toHaveTitle(mode === "login" ? "Log in | MaFolder" : "Create account | MaFolder");
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(mode === "login" ? "Welcome back" : "Create your account");
      await expect(page.getByRole("navigation", { name: "Account access" }).getByRole("link", { name: mode === "login" ? "Log in" : "Sign up" })).toHaveAttribute("aria-current", "page");
      const password = page.getByLabel("Password", { exact: true });
      await password.fill("a-long-example-password");
      await expect(password).toHaveAttribute("type", "password");
      await page.getByRole("button", { name: "Show password", exact: true }).click();
      await expect(password).toHaveAttribute("type", "text");
      await expect(password).toHaveValue("a-long-example-password");
      await page.getByRole("button", { name: "Hide password", exact: true }).click();
      await expect(password).toHaveAttribute("type", "password");
      await password.fill("");
      const submit = page.getByRole("button", { name: mode === "login" ? "Log in" : "Create account", exact: true });
      expect((await submit.boundingBox()).height).toBeLessThanOrEqual(40);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      if (mode === "register") {
        await expect(page.getByRole("link", { name: "Terms of Service", exact: true }).first()).toHaveAttribute("href", "/terms");
        await expect(page.locator("#auth-password-help")).toHaveText("Use at least 12 characters.");
      }
      if (width === 1440) {
        const panel = page.getByRole("complementary").filter({ hasText: "Your sharing workspace" });
        const bounds = await panel.boundingBox();
        for (const paragraph of await panel.locator("p").all()) {
          const box = await paragraph.boundingBox();
          expect(box.x + box.width).toBeLessThanOrEqual(bounds.x + bounds.width);
        }
      }
      await password.blur();
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: `../.cache/auth-preview/${mode}-${width}.png`, fullPage: true });
      if (width === 1440) {
        await page.getByRole("button", { name: "Toggle color theme" }).click();
        await expect(page.locator("html")).toHaveClass(/dark/);
        await page.screenshot({ path: `../.cache/auth-preview/${mode}-dark.png`, fullPage: true });
      }
    });
  }
}

test("registration errors are attached to fields and block invalid submission", async ({ page }) => {
  await anonymousSession(page);
  let submissions = 0;
  await page.route("**/api/v1/auth/register", (route) => { submissions++; return route.fulfill({ status: 422, json: { message: "Invalid registration." } }); });
  await page.goto("/register");
  await page.getByLabel("Your name", { exact: true }).fill("   ");
  await page.getByLabel("Email address", { exact: true }).fill("not-an-email");
  await page.getByLabel("Password", { exact: true }).fill("short");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.getByLabel("Your name", { exact: true })).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#auth-name-error")).toHaveText("Enter your name.");
  await expect(page.locator("#auth-email-error")).toHaveText("Enter a valid email.");
  await expect(page.locator("#auth-password-error")).toHaveText("Use at least 12 characters.");
  expect(submissions).toBe(0);
});

test("password recovery preserves the email and displays confirmation", async ({ page }) => {
  await anonymousSession(page);
  let body;
  await page.route("**/api/v1/auth/forgot-password", (route) => { body = route.request().postDataJSON(); return route.fulfill({ json: { message: "A reset link has been sent if the account exists." } }); });
  await page.goto("/forgot-password?email=sender%40example.test");
  await expect(page.getByLabel("Email address", { exact: true })).toHaveValue("sender@example.test");
  await expect(page.getByLabel("Password", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Send reset link", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("A reset link has been sent");
  expect(body.email).toBe("sender@example.test");
});

test("successful password reset redirects to login with a confirmation", async ({ page }) => {
  await anonymousSession(page);
  let body;
  await page.route("**/api/v1/auth/reset-password", (route) => { body = route.request().postDataJSON(); return route.fulfill({ json: { message: "Your password has been reset." } }); });
  await page.goto("/reset-password?email=sender%40example.test&token=fixture-reset-token");
  await expect(page.getByLabel("Email address", { exact: true })).toHaveValue("sender@example.test");
  await page.getByLabel("Password", { exact: true }).fill("a-new-example-password");
  await page.getByRole("button", { name: "Reset password", exact: true }).click();
  await expect(page).toHaveURL(/\/login\?reset=success$/);
  await expect(page.getByRole("heading", { name: "Welcome back", exact: true })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("Your password has been reset. Log in with your new password.");
  expect(body.token).toBe("fixture-reset-token");
  expect(body.password_confirmation).toBe("a-new-example-password");
});

test("a failed password reset stays on the reset form and shows the error", async ({ page }) => {
  await anonymousSession(page);
  await page.route("**/api/v1/auth/reset-password", route => route.fulfill({ status: 422, json: { message: "This password reset token is invalid." } }));
  await page.goto("/reset-password?email=sender%40example.test&token=invalid-token");
  await page.getByLabel("Password", { exact: true }).fill("a-new-example-password");
  await page.getByRole("button", { name: "Reset password", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "This password reset token is invalid." })).toBeVisible();
  await expect(page).toHaveURL(/\/reset-password\?/);
});
