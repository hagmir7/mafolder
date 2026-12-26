import { test, expect } from "@playwright/test";
import { publicPaths } from "../src/lib/seo.js";

const siteUrl = process.env.E2E_SITE_URL || "http://localhost:3000";
const indexable = process.env.E2E_SEO_INDEXING_ENABLED === "true";
test("every public page returns readable HTML and unique metadata without JavaScript", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    const titles = [];
    for (const path of publicPaths) {
      const response = await page.goto(
        `${test.info().project.use.baseURL}${path}?source=seo-check`,
      );
      expect(response.status(), path).toBe(200);
      expect(response.headers()["content-type"], path).toContain("text/html");
      const main = page.getByRole("main");
      await expect(main, path).toBeVisible();
      // Inspect the parsed document with scripts disabled. Text in React's inline
      // data payload alone cannot satisfy these assertions.
      await expect(main.locator("h1"), path).toBeVisible();
      expect(await main.locator("h2").count(), `${path}: content headings`).toBeGreaterThan(0);
      const paragraphs = await main.locator("p").allTextContents();
      expect(paragraphs.some(text => text.trim().length >= 80), `${path}: explanatory text`).toBe(true);
      await expect(page.getByRole("navigation", { name: "Resources", exact: true }).getByRole("link", { name: "Abuse & DMCA" }), path).toHaveAttribute("href", "/abuse");
      if (path === "/abuse") {
        await expect(main.locator("#copyright")).toContainText("under penalty of perjury");
        await expect(main.locator("#copyright li")).toHaveCount(6);
        await expect(main).toContainText("The operator reviews reports and may request more information");
        await expect(main).toContainText("a statement under penalty of perjury explaining your good-faith belief");
      }
      if (indexable)
        expect((await response.allHeaders())["x-robots-tag"]).toBeUndefined();
      await expect(page.locator("h1")).toHaveCount(1);
      titles.push(await page.title());
      const canonical = await page
        .locator('head link[rel="canonical"]')
        .getAttribute("href");
      expect(new URL(canonical).href).toBe(new URL(path, siteUrl).href);
      await expect(
        page.locator('head meta[name="description"]'),
      ).toHaveAttribute("content", /.{80,}/);
      await expect(page.locator('head meta[name="robots"]')).toHaveAttribute(
        "content",
        indexable ? /^index, follow/ : /noindex/,
      );
      await expect(
        page.locator('head meta[property="og:image"]'),
      ).toHaveAttribute("content", `${siteUrl}/social/og`);
      await expect(
        page.locator('head meta[name="twitter:card"]'),
      ).toHaveAttribute("content", "summary_large_image");
    }
    expect(new Set(titles).size).toBe(publicPaths.length);
    await page.goto(`${test.info().project.use.baseURL}/`);
    const graph = JSON.parse(
      await page.locator('script[type="application/ld+json"]').textContent(),
    );
    expect(graph["@graph"].map((node) => node["@type"])).toEqual([
      "WebSite",
      "WebApplication",
    ]);
    expect(graph["@graph"][0].url).toBe(siteUrl);
  } finally {
    await context.close();
  }
});

test("sitemap allowlists public pages and robots respects the launch switch", async ({
  request,
}) => {
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.ok()).toBeTruthy();
  const xml = await sitemap.text();
  expect(
    [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]),
  ).toEqual(
    indexable
      ? publicPaths.map(path => new URL(path, siteUrl).href)
      : [],
  );
  const robots = await request.get("/robots.txt");
  expect(robots.ok()).toBeTruthy();
  const text = await robots.text();
  expect(text).toMatch(/^Disallow: \/transfers$/m);
  expect(text).toMatch(/^Disallow: \/usage$/m);
  expect(text).not.toMatch(/^Disallow: \/t(?:\/|$)/m);
  if (indexable) {
    expect(text).toContain(`Sitemap: ${siteUrl}/sitemap.xml`);
    expect(text).not.toMatch(/^Disallow: \/t(?:\/|$)/m);
  } else {
    expect(text).toContain("Allow: /");
    expect(text).not.toMatch(/^Disallow: \/$/m);
    expect(text).not.toContain("Sitemap:");
  }
});

test("all private route families send noindex and never emit a canonical bearer URL", async ({
  request,
}) => {
  for (const path of [
    "/t/seo-private-token",
    "/manage/seo-private-id",
    "/manage",
    "/dashboard",
    "/files",
    "/settings",
    "/admin",
    "/login",
    "/register",
    "/forgot-password",
    "/reset-password?token=private-reset-token",
  ]) {
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    expect(response.headers()["x-robots-tag"]).toContain("noindex");
    const html = await response.text();
    expect(html).toMatch(/name="robots" content="noindex/);
    expect(html).not.toMatch(/rel="canonical"/);
    expect(html).not.toContain('property="og:image"');
  }
});

test("social preview is a real branded PNG and icon is served", async ({
  request,
}) => {
  const image = await request.get("/social/og");
  expect(image.ok()).toBeTruthy();
  expect(image.headers()["content-type"]).toContain("image/png");
  const bytes = await image.body();
  expect([...bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  expect(bytes.readUInt32BE(16)).toBe(1200);
  expect(bytes.readUInt32BE(20)).toBe(630);
  const icon = await request.get("/icon.svg");
  expect(icon.ok()).toBeTruthy();
  expect(icon.headers()["content-type"]).toContain("image/svg+xml");
});
