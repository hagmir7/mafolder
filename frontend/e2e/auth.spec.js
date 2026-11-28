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
