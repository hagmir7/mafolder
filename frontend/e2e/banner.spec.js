import { test, expect } from "@playwright/test";

test("home and ready download pages each render one isolated 300x250 banner", async ({ page }) => {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("https://pagead2.googlesyndication.com/**", route => route.fulfill({ body: "" }));
  await page.route("https://bauval.org/**", route => route.fulfill({
    contentType: "application/javascript",
    body: `if (atOptions.key !== '26ce58264be81e02f519f432080bd8fb' || atOptions.width !== 300 || atOptions.height !== 250 || atOptions.format !== 'iframe') throw new Error('Invalid banner options'); document.write('<div id="test-creative">Test advertisement</div>');`,
  }));
  await page.route("**/sanctum/csrf-cookie", route => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/auth/me", route => route.fulfill({ json: { user: null } }));
  await page.route("**/api/v1/capabilities", route => route.fulfill({ json: {} }));
  await page.route("**/api/v1/public/banner-test", route => route.fulfill({ json: {
    state: "ready",
    data: { title: "Banner test transfer", files: [{ id: "file-1", name: "example.txt", size: 42, mime: "text/plain" }], expires_at: "2027-01-01T00:00:00Z", download_count: 0 },
  } }));
  await page.route("**/api/v1/public/banner-test/archive", route => route.fulfill({ json: { state: "none" } }));

  for (const path of ["/", "/t/banner-test"]) {
    await page.goto(path);
    const banner = page.locator('iframe[title="Advertisement"]');
    await expect(banner).toHaveCount(1);
    await expect(banner).toHaveAttribute("width", "300");
    await expect(banner).toHaveAttribute("height", "250");
    await expect(banner).toHaveAttribute("referrerpolicy", "no-referrer");
    await expect(banner).toHaveAttribute("sandbox", "allow-scripts allow-popups allow-popups-to-escape-sandbox");
    await expect(page.frameLocator('iframe[title="Advertisement"]').locator("#test-creative")).toHaveText("Test advertisement");
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await expect(page.getByRole("button", { name: "Download", exact: true })).toBeEnabled();
  await page.goto("/about");
  await expect(page.locator('iframe[title="Advertisement"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});
