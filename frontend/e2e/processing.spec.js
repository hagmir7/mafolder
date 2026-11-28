import { test, expect } from "@playwright/test";

test("processing lists files with locked downloads and refreshes when checks finish", async ({ page }) => {
  let finished = false;
  const files = [
    { id: "one", name: "checked.txt", size: 12, state: "ready", preview: false },
    { id: "two", name: "pending.txt", size: 20, state: "uploaded", preview: false },
    { id: "three", name: "waiting.txt", size: 30, state: "scan_pending", preview: false },
  ];
  await page.route("**/api/v1/public/processing-preview", (route) => route.fulfill({
    json: {
      ...(finished ? {} : { state: "processing", delayed: true }),
      data: { token: "processing-preview", title: "Preparing project files", state: finished ? "ready" : "processing", expires_at: new Date(Date.now() + 86400000).toISOString(), download_count: 0, download_limit: null, files: finished ? files.map((file) => ({ ...file, state: "ready" })) : files },
    },
  }));
  await page.goto("/t/processing-preview");
  await expect(page.getByRole("heading", { name: "Preparing project files" })).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Files checked" })).toHaveAttribute("value", "1");
  await expect(page.getByText("Waiting for security service", { exact: false })).toBeVisible();
  const locked = page.getByRole("button", { name: /Download .* after security checks/ });
  await expect(locked).toHaveCount(3);
  for (const button of await locked.all()) await expect(button).toBeDisabled();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: "test-results/processing-mobile.png", fullPage: true });
  finished = true;
  await expect(page.getByRole("button", { name: "Download", exact: true }).first()).toBeEnabled({ timeout: 10000 });
  await expect(page.getByRole("progressbar", { name: "Files checked" })).toHaveCount(0);
});

test("a blocked transfer replaces the processing list even when old metadata is cached", async ({ page }) => {
  let blocked = false;
  await page.route("**/api/v1/public/blocked-preview", (route) => route.fulfill({
    status: blocked ? 410 : 200,
    json: blocked ? { state: "failed" } : { state: "processing", data: { title: "Pending review", files: [{ id: "one", name: "pending.txt", size: 12, state: "scanning" }] } },
  }));
  await page.goto("/t/blocked-preview");
  await expect(page.getByRole("heading", { name: "Pending review" })).toBeVisible();
  blocked = true;
  await expect(page.getByRole("heading", { name: "This delivery is unavailable." })).toBeVisible({ timeout: 10000 });
  await expect(page.getByRole("list", { name: "Files being prepared" })).toHaveCount(0);
});
