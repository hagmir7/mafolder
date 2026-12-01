import { test, expect } from "@playwright/test";

async function session(page, signedIn = false, failed = false) {
  const transfers = [];
  await page.route("**/sanctum/csrf-cookie", (route) => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/auth/me", (route) => failed ? route.fulfill({ status: 503, json: { message: "Session check unavailable." } }) : signedIn ? route.fulfill({ json: { user: { id: 1, name: "Alex", email_verified_at: "2026-12-01T00:00:00Z", is_admin: false }, storage_bytes: 12, quota_bytes: 2147483648 } }) : route.fulfill({ status: 401, json: { message: "Unauthenticated." } }));
  await page.route("**/api/v1/transfers?**", (route) => {
    transfers.push(route.request().url());
    return route.fulfill({ json: { data: [{ id: "bf34e506-d55c-4cf6-88ad-f71d27218187", title: "Private project", files: [{ id: "file-one", name: "confidential-report.pdf", size: 12, state: "ready" }], state: "ready" }], meta: { total: 1, last_page: 1 } } });
  });
  return transfers;
}

for (const width of [390, 1440]) {
  test(`logged-out visitors see the compact files landing page at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    const transfers = await session(page);
    await page.goto("/files");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Share files online.");
    await expect(page.getByRole("link", { name: "Log in to My files", exact: true })).toHaveAttribute("href", "/login");
    await expect(page.getByRole("link", { name: "Create a transfer", exact: true })).toHaveAttribute("href", "/#create-transfer");
    expect(transfers).toHaveLength(0);
    await expect(page.getByText("confidential-report.pdf", { exact: true })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `../.cache/files-preview/landing-${width}.png`, fullPage: true });
  });
}

test("signed-in users keep the private file manager at the same URL", async ({ page }) => {
  const transfers = await session(page, true);
  await page.goto("/files");
  await expect(page.getByRole("heading", { name: "My files", exact: true })).toBeVisible();
  await expect(page.getByText("confidential-report.pdf", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Share files online/ })).toHaveCount(0);
  await expect(page.locator("[data-nosnippet]")).toContainText("confidential-report.pdf");
  expect(transfers.length).toBeGreaterThan(0);
  const html = await (await page.request.get("/files")).text();
  expect(html).not.toContain("confidential-report.pdf");
});

test("a failed session check shows retry guidance without requesting private files", async ({ page }) => {
  const transfers = await session(page, false, true);
  await page.goto("/files");
  await expect(page.getByRole("alert").filter({ hasText: "We could not check your session" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Check session again" })).toBeVisible();
  expect(transfers).toHaveLength(0);
});

test("files landing content and metadata are available without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto(new URL("/files", test.info().project.use.baseURL).href);
    await expect(page).toHaveTitle("Online File Sharing & Transfer Management | MaFolder");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Share files online.");
    await expect(page.getByRole("heading", { name: "From upload to download in three steps" })).toBeVisible();
    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    expect(new URL(canonical).pathname).toBe("/files");
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", canonical);
    const structured = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
    expect(structured["@graph"].find((entry) => entry["@type"] === "WebPage").url).toBe(canonical);
  } finally { await context.close(); }
});
