import { test, expect } from "@playwright/test";

async function fillLogin(page, email = "login-test@example.test") {
  await page.goto("/login");
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("a-secure-login-test-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
}

test("login persists after a full dashboard reload", async ({ page }) => {
  const email = `login-${Date.now()}@example.test`;
  await page.goto("/register");
  await page.getByLabel("Your name").fill("Login test sender");
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("a-secure-login-test-password");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await fillLogin(page, email);
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("button", { name: "Log out", exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Log out", exact: true })).toBeVisible();
  const session = await page.request.get("http://localhost:8000/api/v1/auth/me");
  expect(session.status()).toBe(200);
  expect((await session.json()).user.email).toBe(email);
});

test("an invalid successful login response shows an error without redirecting", async ({ page }) => {
  await page.route("**/api/v1/auth/login", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "Unexpected hosting response" }));
  await fillLogin(page);
  await expect(page.getByRole("alert").filter({ hasText: "sign-in response could not be verified" })).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

test("a lost session shows an actionable error instead of a login loop", async ({ page }) => {
  await page.route("**/api/v1/auth/login", (route) => route.fulfill({ json: { user: { id: 123, name: "Example" } } }));
  await page.route("**/api/v1/auth/me", (route) => route.fulfill({ status: 401, json: { message: "Unauthenticated." } }));
  await fillLogin(page);
  await expect(page.getByRole("alert").filter({ hasText: "Your login session was not saved" })).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

test("confirmed login reuses the session and opens the dashboard without a document reload", async ({ page }) => {
  let signedIn = false;
  let sessionReads = 0;
  let csrfRequests = 0;
  await page.route("**/sanctum/csrf-cookie", (route) => {
    csrfRequests++;
    return route.fulfill({ status: 204 });
  });
  await page.route("**/api/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/auth/login")) {
      signedIn = true;
      return route.fulfill({ json: { user: { id: 123, name: "Example" } } });
    }
    if (path.endsWith("/auth/me")) {
      sessionReads++;
      return route.fulfill(signedIn
        ? { json: { user: { id: 123, name: "Example", email_verified_at: "2026-01-01" }, storage_bytes: 0, quota_bytes: 1000 } }
        : { status: 401, json: { message: "Unauthenticated." } });
    }
    if (path.endsWith("/transfers")) return route.fulfill({ json: { data: [], meta: { current_page: 1, last_page: 1 } } });
    return route.fulfill({ json: {} });
  });
  await page.goto("/login");
  await expect.poll(() => sessionReads).toBe(1);
  await page.evaluate(() => { window.loginDocumentMarker = "original document"; });
  await page.getByLabel("Email address", { exact: true }).fill("login-test@example.test");
  await page.getByLabel("Password", { exact: true }).fill("a-secure-login-test-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Transfer overview", exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.loginDocumentMarker)).toBe("original document");
  expect(sessionReads).toBe(2);
  expect(csrfRequests).toBe(1);
});
