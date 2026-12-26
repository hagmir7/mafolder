import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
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

test("MaFolder canonical URLs always use HTTPS without www", () => {
  for (const origin of ["https://www.mafolder.com", "http://www.mafolder.com", "http://mafolder.com", "https://mafolder.com"]) {
    const production = getSiteConfig({ SITE_URL: origin, SEO_INDEXING_ENABLED: "true" });
    assert.equal(production.url, "https://mafolder.com");
    assert.equal(production.indexingEnabled, true);
    assert.ok(createSitemap(production).every(entry => new URL(entry.url).origin === "https://mafolder.com"));
  }
  assert.equal(getSiteConfig({ SITE_URL: "https://www.mafolder.com" }).indexingEnabled, false);
  assert.equal(getSiteConfig({ SITE_URL: "http://localhost:3000" }).url, "http://localhost:3000");
});

test("www redirects target the canonical domain and do not match API or lookalike hosts", async () => {
  const { default: config } = await import("../next.config.mjs");
  const redirects = await config.redirects();
  const rule = redirects.find(rule => rule.has?.some(condition => condition.type === "host"));
  assert.equal(rule.source, "/:path*");
  assert.equal(rule.destination, "https://mafolder.com/:path*");
  assert.equal(rule.permanent, true);
  const host = new RegExp(`^${rule.has[0].value}$`);
  assert.ok(host.test("www.mafolder.com"));
  for (const other of ["mafolder.com", "api.mafolder.com", "localhost", "wwwXmafolderXcom", "www.mafolder.com.evil.test"]) assert.ok(!host.test(other));
});

test("sitemap contains only public pages and is empty when indexing is disabled", () => {
  const production = {
    url: "https://parcel.example.com",
    indexingEnabled: true,
  };
  assert.deepEqual(createSitemap(production), [
    { url: "https://parcel.example.com/" },
    { url: "https://parcel.example.com/developers" },
    { url: "https://parcel.example.com/share-folder" },
    { url: "https://parcel.example.com/phone-to-pc" },
    { url: "https://parcel.example.com/send-by-email" },
    { url: "https://parcel.example.com/files" },
    { url: "https://parcel.example.com/dashboard" },
    { url: "https://parcel.example.com/settings" },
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

test("phone-to-PC tool has public metadata while upload sessions and downloads stay private", () => {
  const metadata = publicMetadata({ title: "Phone to PC File Transfer with QR Code", description: "Send files with a QR code.", path: "/phone-to-pc" });
  assert.equal(new URL(metadata.alternates.canonical).pathname, "/phone-to-pc");
  assert.equal(new URL(metadata.openGraph.url).pathname, "/phone-to-pc");
  assert.equal(metadata.twitter.card, "summary_large_image");
  assert.ok(!privatePaths.includes("/phone-to-pc"));
  for (const path of ["/phone-upload", "/t"]) {
    assert.ok(privatePaths.includes(path));
    assert.throws(() => publicMetadata({ title: "Private", description: "Private", path: `${path}/secret` }), /allowlisted/);
  }
});

test("production indexing enables the tool without a conflicting noindex response header", () => {
  const output = execFileSync(process.execPath, ["--input-type=module", "-e", `
    import { publicMetadata, createSitemap } from './src/lib/seo.js';
    import config from './next.config.mjs';
    const metadata = publicMetadata({ title: 'Phone to PC', description: 'QR file transfers', path: '/phone-to-pc' });
    console.log(JSON.stringify({ metadata, sitemap: createSitemap(), headers: await config.headers() }));
  `], { cwd: new URL("..", import.meta.url), env: { ...process.env, SITE_URL: "https://mafolder.example.com", SEO_INDEXING_ENABLED: "true" }, encoding: "utf8" });
  const { metadata, sitemap, headers } = JSON.parse(output);
  assert.equal(metadata.robots.index, true);
  assert.equal(metadata.alternates.canonical, "https://mafolder.example.com/phone-to-pc");
  assert.ok(sitemap.some((entry) => entry.url === metadata.alternates.canonical));
  for (const rule of headers.filter((rule) => ["/:path*", "/phone-to-pc/:path*"].includes(rule.source))) {
    assert.ok(!rule.headers.some((header) => header.key === "X-Robots-Tag" && header.value.includes("noindex")));
  }
  assert.ok(headers.find((rule) => rule.source === "/phone-upload/:path*").headers.some((header) => header.key === "X-Robots-Tag" && header.value.includes("noindex")));
});

test("files landing page is indexable in production while transfer management stays private", () => {
  const output = execFileSync(process.execPath, ["--input-type=module", "-e", `
    import { publicMetadata, createSitemap } from './src/lib/seo.js';
    import config from './next.config.mjs';
    console.log(JSON.stringify({ metadata: publicMetadata({ title: 'File sharing', description: 'Manage transfers', path: '/files' }), sitemap: createSitemap(), headers: await config.headers() }));
  `], { cwd: new URL("..", import.meta.url), env: { ...process.env, SITE_URL: "https://mafolder.example.com", SEO_INDEXING_ENABLED: "true" }, encoding: "utf8" });
  const { metadata, sitemap, headers } = JSON.parse(output);
  assert.equal(metadata.robots.index, true);
  assert.equal(metadata.alternates.canonical, "https://mafolder.example.com/files");
  assert.ok(sitemap.some((entry) => entry.url === metadata.alternates.canonical));
  assert.ok(!headers.some((entry) => entry.source === "/files/:path*"));
  assert.ok(headers.find((entry) => entry.source === "/manage/:path*").headers.some((header) => header.key === "X-Robots-Tag" && header.value.includes("noindex")));
});

test("dashboard and settings public metadata have no conflicting noindex headers", () => {
  const output = execFileSync(process.execPath, ["--input-type=module", "-e", `
    import { publicMetadata, createSitemap } from './src/lib/seo.js';
    import { workspacePages } from './src/lib/workspace-content.js';
    import config from './next.config.mjs';
    console.log(JSON.stringify({ metadata: Object.values(workspacePages).map(publicMetadata), sitemap: createSitemap(), headers: await config.headers() }));
  `], { cwd: new URL("..", import.meta.url), env: { ...process.env, SITE_URL: "https://mafolder.example.com", SEO_INDEXING_ENABLED: "true" }, encoding: "utf8" });
  const { metadata, sitemap, headers } = JSON.parse(output);
  for (const path of ["/dashboard", "/settings"]) {
    const url = `https://mafolder.example.com${path}`;
    const page = metadata.find((entry) => entry.alternates.canonical === url);
    assert.equal(page.robots.index, true);
    assert.equal(page.openGraph.url, url);
    assert.ok(sitemap.some((entry) => entry.url === url));
    assert.ok(!headers.some((entry) => entry.source === `${path}/:path*`));
  }
  assert.ok(headers.find((entry) => entry.source === "/admin/:path*").headers.some((header) => header.key === "X-Robots-Tag" && header.value.includes("noindex")));
});

test("robots allows crawlers to read noindex and omits the sitemap when indexing is disabled", () => {
  const production = {
    url: "https://parcel.example.com",
    indexingEnabled: true,
  };
  const robots = createRobots(production);
  assert.equal(robots.rules.allow, "/");
  for (const path of ["/transfers", "/transfers/{id}/files/{file}/complete", "/usage"])
    assert.ok(robots.rules.disallow.some(prefix => path.startsWith(prefix)), path);
  for (const path of ["/t/public-token", "/developers", "/share-folder", "/files"])
    assert.ok(!robots.rules.disallow.some(prefix => path.startsWith(prefix)), path);
  for (const path of privatePaths)
    assert.ok(!robots.rules.disallow.includes(path));
  assert.equal(robots.sitemap, "https://parcel.example.com/sitemap.xml");
  assert.deepEqual(createRobots({ ...production, indexingEnabled: false }), {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/sanctum/", "/transfers", "/usage"] },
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
