import { test, expect } from "@playwright/test";

async function mockWorkspace(page) {
  let suspended = false;
  let resolved = false;
  const mutations = [];
  await page.route("**/sanctum/csrf-cookie", (route) => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.split("/api/v1/")[1];
    const user = { id: 1, name: "Alex Morgan", email: "alex@example.test", is_admin: true };
    if (path === "auth/me") return route.fulfill({ json: { user, storage_bytes: 1048576, quota_bytes: 21474836480 } });
    if (path === "capabilities") return route.fulfill({ json: { max_files: 20, max_bytes: 2147483648, max_file_bytes: 1992294400, default_days: 1 } });
    if (path === "admin/summary") return route.fulfill({ json: { users: 47, transfers: 123, storage_bytes: 7838315315, reserved_bytes: 2147483648, open_reports: resolved ? 2 : 3 } });
    if (request.method() !== "GET") {
      mutations.push({ path, method: request.method(), body: request.postDataJSON() });
      if (path === "admin/users/1") suspended = request.postDataJSON().suspended;
      if (path === "admin/reports/7/resolve") resolved = true;
      return route.fulfill({ json: { state: "resolved" } });
    }
    const records = {
      reports: [{ id: 7, reason: "Please review unexpected content in this transfer.", transfer_id: "bf34e506-d55c-4cf6-88ad-f71d27218187", state: resolved ? "resolved" : "open" }],
      users: [{ ...user, suspended }],
      transfers: [{ id: "bf34e506-d55c-4cf6-88ad-f71d27218187", title: "Brand assets for the design team", files: [{ name: "brand.pdf" }], state: "ready" }],
      messages: [{ id: 9, topic: "support", name: "Jordan Smith", email: "jordan@example.test", message: "Could you help me download the files from my phone?", created_at: "2026-11-29T12:00:00Z", state: "open" }],
      audit: [{ id: 10, user_id: 1, action: "report.resolved", subject: "7", created_at: "2026-11-29T12:00:00Z" }],
    };
    const key = path?.split("/")[1];
    if (key in records) return route.fulfill({ json: { data: url.searchParams.get("q") === "missing" ? [] : records[key], current_page: Number(url.searchParams.get("page") || 1), last_page: 2, total: records[key].length } });
    return route.fulfill({ status: 404, json: { message: "Not found" } });
  });
  return mutations;
}

for (const [width, height] of [[390, 844], [768, 1024], [1440, 1000]]) {
  test(`admin actions and workspace layout remain usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const mutations = await mockWorkspace(page);
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Admin dashboard" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Workspace statistics" }).getByRole("button")).toHaveCount(4);
    await page.getByRole("button", { name: "Resolve", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Action completed");
    expect(mutations).toContainEqual({ path: "admin/reports/7/resolve", method: "POST", body: null });
    await page.getByRole("navigation", { name: "Administration sections" }).getByRole("button", { name: "Users", exact: true }).click();
    await page.getByRole("button", { name: "Suspend", exact: true }).click();
    await expect(page.getByRole("button", { name: "Restore", exact: true })).toBeEnabled();
    expect(mutations).toContainEqual({ path: "admin/users/1", method: "PATCH", body: { suspended: true } });
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByText("Page 2 of 2", { exact: true })).toBeVisible();
    await page.getByRole("searchbox", { name: "Search users" }).fill("missing");
    await expect(page.getByRole("heading", { name: "No matching records" })).toBeVisible();
    await page.getByRole("button", { name: "Clear search" }).click();
    await expect(page.getByRole("button", { name: "Restore", exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    for (const button of await page.getByRole("button").all()) {
      await expect(button.locator("svg")).not.toHaveCount(0);
      const box = await button.boundingBox();
      expect(box.height).toBeGreaterThanOrEqual(36);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `test-results/admin-${width}.png`, fullPage: true });
    if (width === 1440) {
      await page.getByRole("button", { name: "Toggle color theme" }).click();
      await expect(page.locator("html")).toHaveClass(/dark/);
      await page.screenshot({ path: "test-results/admin-dark.png", fullPage: true });
      await page.getByRole("button", { name: "Toggle color theme" }).click();
    }
    const create = page.getByRole("link", { name: "Create Transfer", exact: true });
    await expect(create).toBeInViewport();
    await create.click();
    await expect(page).toHaveURL(/\/#create-transfer$/);
    await expect(page.getByRole("button", { name: "Browse files", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Create a transfer", exact: true })).toBeVisible();
  });
}

test("a failed admin refresh keeps the dashboard visible and can recover", async ({ page }) => {
  await mockWorkspace(page);
  await page.goto("/admin");
  await expect(page.getByRole("list", { name: "Reports records" })).toContainText("Please review unexpected content");
  const pattern = "**/api/v1/admin/summary";
  await page.route(pattern, route => route.fulfill({ status: 503, json: { message: "Temporary outage" } }));

  await page.getByRole("button", { name: "Refresh", exact: true }).click();

  await expect(page.getByRole("alert").filter({ hasText: "Temporary outage" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Admin dashboard", exact: true })).toBeVisible();
  await expect(page.getByRole("list", { name: "Reports records" })).toContainText("Please review unexpected content");
  await page.unroute(pattern);
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Temporary outage" })).toHaveCount(0);
});

for (const [endpoint, message] of [["summary", "invalid statistics"], ["reports", "invalid records"]]) {
  test(`refresh handles malformed ${endpoint} responses without crashing`, async ({ page }) => {
    const pageErrors = [];
    page.on("pageerror", error => pageErrors.push(error.message));
    await mockWorkspace(page);
    await page.goto("/admin");
    await expect(page.getByRole("list", { name: "Reports records" })).toContainText("Please review unexpected content");
    await page.route(`**/api/v1/admin/${endpoint}*`, route => route.fulfill({ json: { message: "Unexpected hosting response" } }));

    await page.getByRole("button", { name: "Refresh", exact: true }).click();

    await expect(page.getByRole("alert").filter({ hasText: message })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Admin dashboard", exact: true })).toBeVisible();
    await expect(page.getByRole("list", { name: "Reports records" })).toContainText("Please review unexpected content");
    expect(pageErrors).toEqual([]);
  });
}

test("refresh still hides administration when access is revoked", async ({ page }) => {
  await mockWorkspace(page);
  await page.goto("/admin");
  await expect(page.getByRole("list", { name: "Reports records" })).toContainText("Please review unexpected content");
  await page.route("**/api/v1/admin/summary", route => route.fulfill({ status: 403, json: { message: "Forbidden" } }));

  await page.getByRole("button", { name: "Refresh", exact: true }).click();

  await expect(page.getByRole("heading", { name: "Administrator access required", exact: true })).toBeVisible();
  await expect(page.getByRole("list", { name: "Reports records" })).toHaveCount(0);
});

test("navigation honors reduced motion and keeps page content accessible", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mockWorkspace(page);
  await page.goto("/admin");
  await page.getByRole("link", { name: "Create Transfer", exact: true }).click();
  await expect(page.getByRole("button", { name: "Browse files", exact: true })).toBeVisible();
  expect(await page.locator("[data-page-transition]").evaluate((element) => element.getAnimations().length)).toBe(0);
  await page.getByRole("link", { name: "Phone to PC", exact: true }).first().click();
  await expect(page.getByRole("button", { name: "Show QR code" })).toBeVisible();
  expect(await page.locator("[data-page-transition]").evaluate((element) => element.getAnimations().length)).toBe(0);
});

test("Create Transfer starts a fresh upload after a completed transfer", async ({ page }) => {
  await mockWorkspace(page);
  const id = "bf34e506-d55c-4cf6-88ad-f71d27218187";
  const fileId = "21cd0a6c-3a92-41de-a5d7-8859db7af01e";
  await page.route("**/api/v1/transfers", (route) => route.fulfill({ status: 201, json: { data: { id, token: "Abcdefghijklmnopqrstuv", title: "again.txt", files: [{ id: fileId, state: "pending" }] }, management_token: "fixture-management-key" } }));
  await page.route(`**/api/v1/transfers/${id}/**`, (route) => {
    if (route.request().url().endsWith("/init")) return route.fulfill({ json: { method: "PUT", url: new URL("/test-upload", page.url()).href, headers: { "Content-Type": "text/plain" } } });
    return route.fulfill({ json: { complete: true } });
  });
  await page.route("**/test-upload", (route) => route.fulfill({ status: 200, headers: { ETag: '"fixture-etag"' } }));
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Browse files", exact: true })).toBeEnabled();
  await page.getByLabel("Choose files").setInputFiles({ name: "again.txt", mimeType: "text/plain", buffer: Buffer.from("A new transfer") });
  await page.getByRole("button", { name: "Create a transfer", exact: true }).click();
  await expect(page.getByRole("link", { name: "Manage transfer", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Create Transfer", exact: true }).click();
  await expect(page.getByRole("button", { name: "Browse files", exact: true })).toBeEnabled();
  await expect(page.locator("#create-transfer")).toBeVisible();
});
