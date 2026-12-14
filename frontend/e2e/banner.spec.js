import { test, expect } from "@playwright/test";

test("home and ready download pages each render one isolated 300x250 banner", async ({ page }) => {
  const errors = [];
  const referrers = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("https://pagead2.googlesyndication.com/**", route => route.fulfill({ body: "" }));
  await page.route("https://bauval.org/**", async route => {
    referrers.push(await route.request().headerValue("referer"));
    return route.fulfill({
      contentType: "application/javascript",
      body: `if (atOptions.key !== '26ce58264be81e02f519f432080bd8fb' || atOptions.width !== 300 || atOptions.height !== 250 || atOptions.format !== 'iframe') throw new Error('Invalid banner options'); document.write('<div id="test-creative">Test advertisement</div>'); document.body.dataset.publisher = document.referrer; try { parent.document.body; throw new Error('Parent DOM exposed'); } catch (error) { if (error.name !== 'SecurityError') throw error; }`,
    });
  });
  await page.route("**/sanctum/csrf-cookie", route => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/auth/me", route => route.fulfill({ json: { user: null } }));
  await page.route("**/api/v1/capabilities", route => route.fulfill({ json: {} }));
  await page.route("**/api/v1/public/banner-test", route => route.fulfill({ json: {
    state: "ready",
    data: { title: "Banner test transfer", files: [{ id: "file-1", name: "example.txt", size: 42, mime: "text/plain" }], expires_at: "2027-01-01T00:00:00Z", download_count: 0 },
  } }));
  await page.route("**/api/v1/public/banner-test/archive", route => route.fulfill({ json: { state: "none" } }));

  for (const path of ["/?private=do-not-share#local-token", "/t/banner-test?private=do-not-share#local-token"]) {
    await page.goto(path);
    const expectedOrigin = `${new URL(page.url()).origin}/`;
    const banner = page.locator('iframe[title="Advertisement"]');
    await expect(banner).toHaveCount(1);
    await expect(banner).toHaveAttribute("width", "300");
    await expect(banner).toHaveAttribute("height", "250");
    await expect(banner).toHaveAttribute("referrerpolicy", "strict-origin");
    await expect(banner).toHaveAttribute("sandbox", "allow-scripts allow-popups allow-popups-to-escape-sandbox");
    await expect(page.frameLocator('iframe[title="Advertisement"]').locator("#test-creative")).toHaveText("Test advertisement");
    await expect(page.frameLocator('iframe[title="Advertisement"]').locator("body")).toHaveAttribute("data-publisher", expectedOrigin);
    const bannerResponse = await page.request.get("/ads/banner");
    expect(bannerResponse.headers()["referrer-policy"]).toBe("strict-origin");
    expect(bannerResponse.headers()["cache-control"]).toContain("s-maxage=3600");
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await expect(page.getByRole("button", { name: "Download", exact: true })).toBeEnabled();
  await page.goto("/about");
  await expect(page.locator('iframe[title="Advertisement"]')).toHaveCount(0);
  expect(referrers).toHaveLength(2);
  // Opaque sandbox origins may suppress outbound HTTP referrers entirely.
  for (const referrer of referrers) expect([null, `${new URL(page.url()).origin}/`]).toContain(referrer);
  expect(errors).toEqual([]);
});
