import { test, expect } from "@playwright/test";

async function workspaceSession(page, signedIn = false, failed = false) {
  let name = "Private account name";
  const writes = [];
  const reads = [];
  await page.route("**/sanctum/csrf-cookie", (route) => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.split("/api/v1/")[1];
    if (path === "auth/me") return route.fulfill(failed ? { status: 503, json: { message: "Session unavailable." } } : signedIn ? { json: { user: { id: 1, name, email: "private@example.test", email_verified_at: "2026-12-01T00:00:00Z", notify_downloads: true, is_admin: false }, storage_bytes: 12, quota_bytes: 2147483648 } } : { status: 401, json: { message: "Unauthenticated." } });
    if (path === "auth/profile") {
      const body = request.postDataJSON();
      writes.push(body); name = body.name;
      return route.fulfill({ json: { updated: true } });
    }
    if (path === "transfers") {
      reads.push(path);
      return route.fulfill({ json: { data: [{ id: "bf34e506-d55c-4cf6-88ad-f71d27218187", title: "Confidential transfer", files: [], state: "ready", expires_at: "2099-01-01T00:00:00Z", download_count: 0 }], meta: { total: 1, last_page: 1 } } });
    }
    return route.fulfill({ status: 404, json: { message: "Not found" } });
  });
  return { reads, writes };
}

for (const route of ["dashboard", "settings"]) {
  for (const width of [390, 1440]) {
    test(`${route} gives logged-out visitors a compact landing at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
      const { reads, writes } = await workspaceSession(page);
      await page.goto(`/${route}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(route === "dashboard" ? "Your transfers, together. Your next step, clear." : "Your account. Your preferences.");
      await expect(page.getByRole("link", { name: route === "dashboard" ? "Log in to your dashboard" : "Log in to account settings", exact: true })).toHaveAttribute("href", "/login");
      expect(reads).toHaveLength(0);
      expect(writes).toHaveLength(0);
      await expect(page.getByLabel("Current password", { exact: true })).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: `../.cache/workspace-preview/${route}-${width}.png`, fullPage: true });
    });
  }

  test(`${route} landing remains readable without JavaScript and includes canonical metadata`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    try {
      const page = await context.newPage();
      await page.goto(new URL(`/${route}`, baseURL).href);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
      expect(new URL(canonical).pathname).toBe(`/${route}`);
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", canonical);
      const data = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
      expect(data["@graph"].find((item) => item["@type"] === "WebPage").url).toBe(canonical);
      await expect(page.getByText("private@example.test", { exact: true })).toHaveCount(0);
    } finally { await context.close(); }
  });

  test(`${route} avoids private requests when its session check fails`, async ({ page }) => {
    const { reads, writes } = await workspaceSession(page, false, true);
    await page.goto(`/${route}`);
    await expect(page.getByRole("alert").filter({ hasText: "We could not check your session" })).toBeVisible();
    expect(reads).toHaveLength(0);
    expect(writes).toHaveLength(0);
  });
}

test("signed-in dashboard keeps the transfer overview without public landing copy", async ({ page }) => {
  const { reads } = await workspaceSession(page, true);
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Transfer overview", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Confidential transfer/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Log in to your dashboard" })).toHaveCount(0);
  expect(reads.length).toBeGreaterThan(0);
  const html = await (await page.request.get("/dashboard")).text();
  expect(html).not.toContain("Confidential transfer");
});

test("signed-in settings retains profile and password updates behind the session check", async ({ page }) => {
  const { reads, writes } = await workspaceSession(page, true);
  await page.goto("/settings");
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Private account name");
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue("private@example.test");
  await page.getByLabel("Name", { exact: true }).fill("Updated private name");
  await page.getByLabel("Current password", { exact: true }).fill("current-fixture-password");
  await page.getByLabel("New password", { exact: true }).fill("new-fixture-password");
  await page.getByLabel("Confirm new password", { exact: true }).fill("new-fixture-password");
  await page.getByRole("button", { name: "Save preferences", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Your preferences are saved.");
  expect(writes).toEqual([{ name: "Updated private name", notify_downloads: true, current_password: "current-fixture-password", password: "new-fixture-password", password_confirmation: "new-fixture-password" }]);
  expect(reads).toHaveLength(0);
  const html = await (await page.request.get("/settings")).text();
  expect(html).not.toContain("private@example.test");
  expect(html).not.toContain("Updated private name");
});
