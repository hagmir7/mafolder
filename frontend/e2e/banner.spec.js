import { test, expect } from "@playwright/test";

test("home and ready downloads omit legacy banners and keep AdSense", async ({ page }) => {
  const legacyRequests = [];
  page.on("request", request => {
    if (request.url().includes("bauval.org") || new URL(request.url()).pathname === "/ads/banner") legacyRequests.push(request.url());
  });
  await page.route("https://pagead2.googlesyndication.com/**", route => route.fulfill({ body: "" }));
  await page.route("**/sanctum/csrf-cookie", route => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/auth/me", route => route.fulfill({ json: { user: null } }));
  await page.route("**/api/v1/capabilities", route => route.fulfill({ json: {} }));
  await page.route("**/api/v1/public/banner-test", route => route.fulfill({ json: {
    state: "ready",
    data: { title: "Banner test transfer", files: [{ id: "file-1", name: "example.txt", size: 42, mime: "text/plain" }], expires_at: "2099-01-01T00:00:00Z", download_count: 0 },
  } }));
  await page.route("**/api/v1/public/banner-test/archive", route => route.fulfill({ json: { state: "none" } }));
  for (const path of ["/", "/t/banner-test"]) {
    await page.goto(path);
    await expect(page.getByRole("complementary", { name: "Advertisement", exact: true })).toHaveCount(0);
    await expect(page.locator('iframe[title="Advertisement"]')).toHaveCount(0);
    await expect(page.locator('head script[src*="pagead/js/adsbygoogle.js"]')).toHaveCount(1);
  }
  await expect(page.getByRole("button", { name: "Download", exact: true })).toBeEnabled();
  expect(legacyRequests).toEqual([]);
  expect((await page.request.get("/ads/banner")).status()).toBe(404);
});
