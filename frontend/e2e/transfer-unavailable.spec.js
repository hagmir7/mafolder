import { test, expect } from "@playwright/test";
async function session(page) {
  await page.route("https://pagead2.googlesyndication.com/**", route => route.fulfill({ body: "" }));
  await page.route("**/sanctum/csrf-cookie", route => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/auth/me", route => route.fulfill({ json: { user: null } }));
}
for (const width of [390, 1440]) {
  test(`expired links show useful next steps without download or retry actions at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await session(page);
    let downloads = 0;
    await page.route("**/api/v1/public/expired-test", route => route.fulfill({ status: 410, json: { state: "expired" } }));
    await page.route("**/downloads/**", route => { downloads++; return route.abort(); });
    await page.goto("/t/expired-test");
    await expect(page.getByRole("heading", { level: 1, name: "This transfer has expired.", exact: true })).toBeVisible();
    await expect(page.getByRole("main")).toContainText("Ask the sender to upload the files again");
    await expect(page.getByRole("link", { name: "Back to home", exact: true })).toHaveAttribute("href", "/");
    await expect(page.getByRole("link", { name: "Get help", exact: true })).toHaveAttribute("href", "/contact");
    await expect(page.getByRole("link", { name: "Report this transfer", exact: true })).toHaveAttribute("href", "/abuse");
    await expect(page.getByRole("button", { name: "Try again", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Download", exact: true })).toHaveCount(0);
    expect(downloads).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (width === 390) await page.screenshot({ path: test.info().outputPath("expired-mobile.png"), fullPage: true });
  });
}

test("temporary errors offer a real retry and do not claim the transfer has expired", async ({ page }) => {
  await session(page);
  let requests = 0;
  await page.route("**/api/v1/public/retry-test", route => {
    requests++;
    return route.fulfill(requests === 1 ? { status: 503, json: { message: "Service temporarily unavailable" } } : { json: { data: { title: "Your available files", state: "ready", expires_at: "2099-01-01T00:00:00Z", download_count: 0, files: [{ id: "one", name: "example.txt", size: 12, mime: "text/plain" }] } } });
  });
  await page.route("**/api/v1/public/retry-test/archive", route => route.fulfill({ json: { state: "none" } }));
  await page.goto("/t/retry-test");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("We couldn't open this transfer.");
  await expect(page.getByText("This transfer has expired.", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your available files");
  expect(requests).toBe(2);
});

test("missing links give link-checking guidance without claiming files were deleted", async ({ page }) => {
  await session(page);
  await page.route("**/api/v1/public/missing-test", route => route.fulfill({ status: 404, json: { message: "Not found" } }));
  await page.goto("/t/missing-test");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("We couldn't find this transfer.");
  await expect(page.getByRole("main")).toContainText("Check that you copied the entire link");
});
