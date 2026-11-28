import { test, expect } from "@playwright/test";
test("landing interface, validation, dark theme and mobile layout", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Private file sharing, made simple." }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Browse files" }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Create a transfer" }).click();
  await expect(page.getByText("Choose at least one file.")).toBeVisible();
  await page.getByRole("button", { name: "Toggle color theme" }).click();
  await expect(page.locator("html")).toHaveClass(/(?:^|\s)dark(?:\s|$)/);
  await page.getByRole("button", { name: "Toggle color theme" }).click();
  await page.screenshot({
    path: "test-results/landing-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("button", { name: "Browse files" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/landing-mobile.png",
    fullPage: true,
  });
  expect(errors).toEqual([]);
});
test("registration uses cookie session and dashboard contains real empty state", async ({
  page,
}) => {
  await page.goto("/register");
  await page.getByLabel("Your name").fill("Browser verification");
  await page
    .getByLabel("Email address")
    .fill(`browser-${Date.now()}@example.test`);
  await page
    .getByLabel("Password", { exact: true })
    .fill("a-secure-testing-password");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(page).toHaveURL(/dashboard/);
  await expect(
    page.getByRole("heading", { name: "No transfers here yet." }),
  ).toBeVisible();
  await expect(
    page.getByText("Verify your email to keep your account secure.", {
      exact: false,
    }),
  ).toBeVisible();
  await page.getByRole("link", { name: "My files" }).click();
  await expect(
    page.getByRole("heading", { name: "Everything, in its place." }),
  ).toBeVisible();
});
