import { test, expect } from "@playwright/test";
import { createServer } from "node:http";

test.setTimeout(30000);
const article = { id: 1, title: "Sharing project folders safely", slug: "sharing-project-folders", excerpt: "A practical guide to preparing project folders, protecting your share links, and helping recipients download their files with confidence.", content: "## Prepare your project\n\nKeep your original files and choose the folder you want to send. Review the contents before creating a private transfer link.\n\n- Check the filenames\n- Set an expiry date\n\n## Share with care\n\nSend any password separately and download only files you expect. <img src=x onerror=alert(1)> is text, not executable HTML.", meta_title: "Share Project Folders Safely", meta_description: "Learn how to prepare a project folder, keep your share link private, and help recipients download the right files from MaFolder.", is_published: true, published_at: "2026-12-26T12:00:00+00:00", updated_at: "2026-12-26T12:00:00+00:00" };
let records;
let server;
let forwardedCredentials;
test.beforeAll(async () => {
  server = createServer((request, response) => {
    if (request.headers.cookie || request.headers.authorization) forwardedCredentials = true;
    const url = new URL(request.url, "http://127.0.0.1:8107");
    const posts = records.filter(post => post.is_published);
    let body;
    if (url.pathname === "/api/v1/blog") body = { data: posts.map(({ content, is_published, ...post }) => post), current_page: 1, last_page: 1, total: posts.length };
    else if (url.pathname === "/api/v1/blog/sitemap") body = { data: posts.map(({ slug, updated_at }) => ({ slug, updated_at })) };
    else { const post = posts.find(post => `/api/v1/blog/${post.slug}` === url.pathname); if (post) body = { data: post }; }
    response.writeHead(body ? 200 : 404, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    response.end(JSON.stringify(body || { message: "Not found" }));
  });
  await new Promise((resolve, reject) => { server.once("error", reject); server.listen(8107, "127.0.0.1", resolve); });
});
test.beforeEach(() => { records = [{ ...article }, { ...article, id: 99, title: "Private draft", slug: "private-draft", is_published: false }]; forwardedCredentials = false; });
test.afterAll(async () => { if (server?.listening) await new Promise(resolve => server.close(resolve)); });
async function session(page, user) {
  await page.route("https://pagead2.googlesyndication.com/**", route => route.fulfill({ body: "" }));
  await page.route("**/sanctum/csrf-cookie", route => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/auth/me", route => route.fulfill({ json: { user } }));
}

test("published blog and full article render without JavaScript, including safe content and metadata", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto(new URL("/blog", baseURL).href);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("File sharing, made clearer.");
    await expect(page.getByRole("link", { name: article.title, exact: true })).toHaveAttribute("href", `/blog/${article.slug}`);
    await expect(page.getByText("Private draft", { exact: true })).toHaveCount(0);
    await page.goto(new URL(`/blog/${article.slug}`, baseURL).href);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(article.title);
    await expect(page.getByRole("heading", { name: "Share with care", exact: true })).toBeVisible();
    await expect(page.getByRole("main")).toContainText("Send any password separately");
    await expect(page.getByRole("main").locator("img")).toHaveCount(0);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", article.meta_description);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `http://localhost:3000/blog/${article.slug}`);
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute("content", "article");
    const structured = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
    expect(structured["@type"]).toBe("BlogPosting");
    expect(structured.headline).toBe(article.title);
    expect(forwardedCredentials).toBe(false);
  } finally { await context.close(); }
});

test("unpublished and unknown article URLs stay unavailable and unpublishing takes effect without a build", async ({ request }) => {
  for (const slug of ["private-draft", "not-a-real-article"]) {
    const response = await request.get(`/blog/${slug}`);
    expect(response.status()).toBe(404);
    expect(await response.text()).not.toContain(article.content);
  }
  expect((await request.get(`/blog/${article.slug}`)).status()).toBe(200);
  records[0].is_published = false;
  const response = await request.get(`/blog/${article.slug}`);
  expect(response.status()).toBe(404);
  expect(await response.text()).toContain("noindex");
});

for (const user of [null, { id: 2, name: "Member", is_admin: false }, { id: 3, name: "Suspended", is_admin: true, suspended: true }]) {
  test(`blog editor blocks ${user?.name || "guests"} before loading private posts`, async ({ page }) => {
    await session(page, user);
    let reads = 0;
    await page.route("**/api/v1/admin/blog**", route => { reads++; return route.fulfill({ status: 403, json: { message: "Forbidden" } }); });
    await page.goto("/admin/blog");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Administrator access required");
    expect(reads).toBe(0);
    await expect(page.getByLabel("Article content", { exact: true })).toHaveCount(0);
  });
}

for (const width of [390, 1440]) {
  test(`admin can draft, preview, publish, unpublish and delete at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await session(page, { id: 1, name: "Admin", is_admin: true });
    const writes = [];
    await page.route("**/api/v1/admin/blog**", route => {
      const request = route.request();
      if (request.method() === "GET") return route.fulfill({ json: { data: records, current_page: 1, last_page: 1, total: records.length } });
      if (request.method() === "DELETE") { records = records.filter(post => post.id !== 2); return route.fulfill({ status: 204 }); }
      const body = request.postDataJSON();
      writes.push({ ...body });
      const result = { ...body, id: 2, published_at: body.is_published || records.some(post => post.id === 2 && post.published_at) ? article.published_at : null, updated_at: article.updated_at };
      records = [...records.filter(post => post.id !== 2), result];
      return route.fulfill({ status: request.method() === "POST" ? 201 : 200, json: { data: result } });
    });
    await page.goto("/admin/blog");
    await page.getByLabel("Title", { exact: true }).fill("A new sharing guide");
    await expect(page.getByLabel("URL slug", { exact: true })).toHaveValue("a-new-sharing-guide");
    await page.getByLabel("Excerpt", { exact: true }).fill(article.excerpt);
    await page.getByLabel("Article content", { exact: true }).fill(article.content);
    await page.getByRole("button", { name: "Preview content", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Prepare your project", exact: true })).toBeVisible();
    await expect(page.getByRole("main").locator("img")).toHaveCount(0);
    await page.getByRole("button", { name: "Edit content", exact: true }).click();
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Draft saved" })).toBeVisible();
    expect(writes[0].is_published).toBe(false);
    await page.getByLabel("Publish publicly", { exact: true }).check();
    await page.getByRole("button", { name: "Publish article", exact: true }).click();
    await expect(page.getByRole("link", { name: "Open published article", exact: true })).toHaveAttribute("href", "/blog/a-new-sharing-guide");
    expect(writes[1].is_published).toBe(true);
    await expect(page.getByLabel("URL slug", { exact: true })).toHaveAttribute("readonly", "");
    await page.getByLabel("Publish publicly", { exact: true }).uncheck();
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Draft saved" })).toBeVisible();
    expect(writes[2].is_published).toBe(false);
    page.once("dialog", dialog => dialog.accept());
    await page.getByRole("button", { name: "Delete article", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Article deleted" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
