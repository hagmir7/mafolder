import { test, expect } from "@playwright/test";

const secret = "mf_live_" + "a".repeat(64);
async function mockAccount(page, mode = "verified") {
  let records = [];
  let reads = 0;
  await page.route("https://pagead2.googlesyndication.com/**", route => route.fulfill({ contentType: "application/javascript", body: "/* disabled in tests */" }));
  await page.route("**/sanctum/csrf-cookie", route => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/**", route => {
    const endpoint = new URL(route.request().url()).pathname;
    if (endpoint.endsWith("/auth/me")) return route.fulfill({ json: { user: mode === "guest" ? null : { id: 1, name: "Developer", email: "developer@example.test", email_verified_at: mode === "verified" ? "2026-12-14" : null }, storage_bytes: 0, quota_bytes: 21474836480 } });
    if (endpoint.endsWith("/api-keys")) {
      if (route.request().method() === "POST") {
        records = [{ id: 1, name: route.request().postDataJSON().name, prefix: secret.slice(0, 16), limit_bytes: 10000000000, used_bytes: 2500000000, remaining_bytes: 7500000000, last_used_at: null, revoked_at: null }];
        return route.fulfill({ status: 201, json: { data: records[0], key: secret } });
      }
      reads++;
      return route.fulfill({ json: { data: records } });
    }
    if (endpoint.endsWith("/api-keys/1") && route.request().method() === "DELETE") {
      records[0].revoked_at = "2026-12-14";
      return route.fulfill({ json: { message: "API key revoked." } });
    }
    return route.fulfill({ status: 404, json: { message: "Not found" } });
  });
  return () => reads;
}
for (const width of [390, 1440]) {
  test(`API keys can be created, copied, and revoked at ${width}px`, async ({ page }) => {
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.setViewportSize({ width, height: 900 });
    await mockAccount(page);
    await page.goto("/api-keys");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await page.getByLabel("Key name", { exact: true }).fill("My website");
    await page.getByRole("button", { name: "Create key", exact: true }).click();
    await expect(page.getByLabel("API key secret")).toHaveText(secret);
    await expect(page.getByRole("progressbar", { name: "My website lifetime upload usage" })).toHaveAttribute("value", "2500000000");
    await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: { async writeText(value) { window.__copiedKey = value; } }, configurable: true }));
    await page.getByRole("button", { name: "Copy API key" }).click();
    expect(await page.evaluate(() => window.__copiedKey)).toBe(secret);
    expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(secret);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `../.cache/developer-preview/keys-${width}.png`, fullPage: true });
    await page.reload();
    await expect(page.getByRole("heading", { name: "My website", exact: true })).toBeVisible();
    await expect(page.getByLabel("API key secret")).toHaveCount(0);
    expect(await (await page.request.get("/api-keys")).text()).not.toContain(secret);
    await page.getByRole("button", { name: "Revoke My website", exact: true }).click();
    await expect(page.getByText("Revoked", { exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  });
}
for (const mode of ["guest", "unverified"]) {
  test(`${mode} accounts cannot create API keys`, async ({ page }) => {
    const reads = await mockAccount(page, mode);
    await page.goto("/api-keys");
    await expect(page.getByRole("heading", { name: mode === "guest" ? "Connect your application" : "Verify your email first", exact: true })).toBeVisible();
    await expect(page.getByLabel("Key name", { exact: true })).toHaveCount(0);
    expect(reads()).toBe(0);
  });
}
test("developer documentation, examples, and OpenAPI are available without JavaScript", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 900 } });
  try {
    const page = await context.newPage();
    await page.goto(new URL("/developers", baseURL).href);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("File sharing API for developers");
    expect(new URL(await page.locator('link[rel="canonical"]').getAttribute("href")).pathname).toBe("/developers");
    await expect(page.getByText("Idempotency-Key", { exact: false }).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const quickstart = await page.locator("#quickstart pre code").first().textContent();
    expect(quickstart).toContain(String.fromCharCode(92, 10));
    expect(quickstart).toContain(String.raw`\"files\"`);
    const templateCells = page.locator("#endpoints tbody tr td:nth-child(2)");
    expect(await templateCells.count()).toBeGreaterThan(0);
    for (const cell of await templateCells.all()) {
      const text = await cell.textContent();
      expect(text).toMatch(/^https?:\/\/[^/]+\/api\/developer\/v1\//);
      await expect(cell.locator("a")).toHaveCount(0);
    }
    const specResponse = await page.request.get("/developer-openapi.json");
    expect(specResponse.headers()["x-robots-tag"]).toContain("noindex");
    const spec = await specResponse.json();
    expect(spec.openapi).toBe("3.1.0");
    expect(spec.components.securitySchemes.bearerApiKey.scheme).toBe("bearer");
    expect(spec.paths["/transfers"].post.parameters[0].name).toBe("Idempotency-Key");
    const exampleResponse = await page.request.get("/examples/upload.mjs");
    expect(exampleResponse.headers()["x-robots-tag"]).toContain("noindex");
    const example = await exampleResponse.text();
    for (const path of ["/transfers", "/usage", "/transfers/%7Bid%7D/files/%7Bfile%7D/complete"]) {
      expect((await page.request.get(path)).status()).toBe(404);
    }
    expect(example).toContain("MAFOLDER_API_KEY");
    expect(example).toContain("duplex: \"half\"");
    await page.screenshot({ path: "../.cache/developer-preview/docs-mobile.png", fullPage: true });
  } finally { await context.close(); }
});
