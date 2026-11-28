import test from "node:test";
import assert from "node:assert/strict";
import {
  getSiteConfig,
  createRobots,
  createSitemap,
  privatePaths,
  privateMetadata,
  publicMetadata,
  serializeStructuredData,
} from "../src/lib/seo.js";

test("indexing requires explicit opt-in and a public HTTPS hostname", () => {
  for (const url of [
    "http://localhost:3000",
    "https://localhost:3000",
    "https://127.0.0.1",
    "https://[::1]",
    "https://192.168.1.5",
    "https://staging.local",
    "https://parcel.test",
    "http://parcel.example.com",
  ]) {
    assert.equal(
      getSiteConfig({ SITE_URL: url, SEO_INDEXING_ENABLED: "true" })
        .indexingEnabled,
      false,
      url,
    );
  }
  assert.equal(
    getSiteConfig({ SITE_URL: "https://parcel.example.com" }).indexingEnabled,
    false,
  );
  assert.deepEqual(
    getSiteConfig({
      SITE_URL: "https://parcel.example.com/?tracking=1",
      SEO_INDEXING_ENABLED: "true",
    }),
    { url: "https://parcel.example.com", indexingEnabled: true },
  );
  assert.throws(
    () =>
      getSiteConfig({ SITE_URL: "https://user:password@parcel.example.com" }),
    /without credentials/,
  );
});

test("sitemap contains only public pages and is empty when indexing is disabled", () => {
  const production = {
    url: "https://parcel.example.com",
    indexingEnabled: true,
  };
  assert.deepEqual(createSitemap(production), [
    { url: "https://parcel.example.com/" },
    { url: "https://parcel.example.com/how-it-works" },
    { url: "https://parcel.example.com/security" },
    { url: "https://parcel.example.com/about" },
    { url: "https://parcel.example.com/contact" },
    { url: "https://parcel.example.com/terms" },
    { url: "https://parcel.example.com/privacy" },
  ]);
  assert.deepEqual(
    createSitemap({ ...production, indexingEnabled: false }),
    [],
  );
  assert.throws(
    () =>
      publicMetadata({
        title: "Leaked transfer",
        description: "private",
        path: "/t/private-token",
      }),
    /allowlisted/,
  );
});

test("robots allows crawlers to read noindex and omits the sitemap when indexing is disabled", () => {
  const production = {
    url: "https://parcel.example.com",
    indexingEnabled: true,
  };
  const robots = createRobots(production);
  assert.equal(robots.rules.allow, "/");
  for (const path of privatePaths)
    assert.ok(!robots.rules.disallow.includes(path));
  assert.equal(robots.sitemap, "https://parcel.example.com/sitemap.xml");
  assert.deepEqual(createRobots({ ...production, indexingEnabled: false }), {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/sanctum/"] },
  });
  assert.equal(privateMetadata("Private transfer").robots.index, false);
  assert.equal(
    privateMetadata("Private transfer").robots.googleBot.noimageindex,
    true,
  );
});

test("structured data cannot terminate its script element and round-trips safely", () => {
  const data = { name: '</script><script>alert("xss")</script>' };
  const serialized = serializeStructuredData(data);
  assert.ok(!serialized.includes("<"));
  assert.deepEqual(JSON.parse(serialized), data);
});
