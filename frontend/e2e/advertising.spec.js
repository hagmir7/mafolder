import { test, expect } from "@playwright/test";

test("AdSense script loads once in head with the supplied publisher and survives navigation", async ({ page }) => {
  await page.route("https://pagead2.googlesyndication.com/**", route => route.fulfill({ contentType: "application/javascript", body: "window.__mafolderAdLoads = (window.__mafolderAdLoads || 0) + 1;" }));
  await page.route("**/sanctum/csrf-cookie", route => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/auth/me", route => route.fulfill({ status: 401, json: { message: "Unauthenticated." } }));
  const response = await page.goto("/about");
  const script = page.locator('head script[src*="pagead/js/adsbygoogle.js"]');
  await expect(script).toHaveCount(1);
  await expect(script).toHaveAttribute("src", "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1482806624309021");
  await expect(script).toHaveAttribute("async", "");
  await expect(script).toHaveAttribute("crossorigin", "anonymous");
  await expect(page.locator('meta[name="google-adsense-account"]')).toHaveAttribute("content", "ca-pub-1482806624309021");
  await expect.poll(() => page.evaluate(() => window.__mafolderAdLoads)).toBe(1);
  const csp = response.headers()["content-security-policy"];
  expect(csp).toContain("https://*.googlesyndication.com");
  expect(csp).toContain("object-src 'none'");
  expect(csp).toContain("frame-ancestors 'none'");
  await page.getByRole("navigation", { name: "Resources" }).getByRole("link", { name: "Contact us", exact: true }).click();
  await expect(page).toHaveURL(/\/contact$/);
  await expect(script).toHaveCount(1);
  expect(await page.evaluate(() => window.__mafolderAdLoads)).toBe(1);
  const adsTxt = await page.request.get("/ads.txt");
  expect(adsTxt.status()).toBe(200);
  expect(await adsTxt.text()).toBe("google.com, pub-1482806624309021, DIRECT, f08c47fec0942fa0\n");
});
