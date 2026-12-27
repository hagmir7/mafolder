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
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", article.excerpt);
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
      const result = { ...body, id: 2, slug: "a-new-sharing-guide", published_at: body.is_published || records.some(post => post.id === 2 && post.published_at) ? article.published_at : null, updated_at: article.updated_at };
      records = [...records.filter(post => post.id !== 2), result];
      return route.fulfill({ status: request.method() === "POST" ? 201 : 200, json: { data: result } });
    });
    await page.goto("/admin/blog");
    await page.getByLabel("Title", { exact: true }).fill("A new sharing guide");
    await expect(page.getByLabel("URL slug", { exact: true })).toHaveCount(0);
    await expect(page.getByLabel("SEO title (optional)", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Generated automatically from your title when you save.")).toBeVisible();
    await page.getByLabel("Excerpt", { exact: true }).fill(article.excerpt);
    const content = page.getByRole("textbox", { name: "Article content", exact: true });
    await expect(content).toBeEditable();
    await content.evaluate((element, html) => {
      element.focus();
      const clipboard = new DataTransfer();
      clipboard.setData("text/html", html);
      element.dispatchEvent(new ClipboardEvent("paste", { clipboardData: clipboard, bubbles: true, cancelable: true }));
    }, `<h2>Prepare your project</h2><p><strong>Keep your original files</strong> and review the contents before creating a transfer. ${article.excerpt}</p><ul><li>Check the filenames</li><li>Set an expiry date</li></ul>`);
    await expect(content.locator("strong")).toContainText("Keep your original files");
    if (width === 390) await page.screenshot({ path: test.info().outputPath("rich-editor-mobile.png"), fullPage: true });
    await page.getByRole("button", { name: "Preview content", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Prepare your project", exact: true })).toBeVisible();
    await expect(page.getByRole("main").locator("img")).toHaveCount(0);
    await page.getByRole("button", { name: "Edit content", exact: true }).click();
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Draft saved" })).toBeVisible();
    expect(writes[0].is_published).toBe(false);
    expect(writes[0].content_format).toBe("tiptap");
    expect(JSON.parse(writes[0].content).type).toBe("doc");
    expect(writes[0]).not.toHaveProperty("slug");
    expect(writes[0]).not.toHaveProperty("meta_title");
    await page.getByLabel("Publish publicly", { exact: true }).check();
    await page.getByRole("button", { name: "Publish article", exact: true }).click();
    await expect(page.getByRole("link", { name: "Open published article", exact: true })).toHaveAttribute("href", "/blog/a-new-sharing-guide");
    expect(writes[1].is_published).toBe(true);
    await expect(page.getByRole("main")).toContainText("/blog/a-new-sharing-guide");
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


test("rich article formatting and title/excerpt metadata render in the initial HTML", async ({ browser, baseURL }) => {
  records[0] = { ...article, content_format: "tiptap", content: JSON.stringify({ type: "doc", content: [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "A rich-text article" }] },
    { type: "paragraph", content: [{ type: "text", text: "Formatted article text", marks: [{ type: "bold" }, { type: "italic" }] }, { type: "text", text: " Read the sharing guide", marks: [{ type: "link", attrs: { href: "/how-it-works" } }] }] },
    { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "A useful checklist item" }] }] }] },
  ] }) };
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto(new URL(`/blog/${article.slug}`, baseURL).href);
    await expect(page).toHaveTitle(`${article.title} | MaFolder`);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", article.excerpt);
    await expect(page.getByRole("main").locator("strong")).toHaveText("Formatted article text");
    await expect(page.getByRole("link", { name: "Read the sharing guide", exact: true })).toHaveAttribute("href", "/how-it-works");
    await expect(page.getByRole("listitem").filter({ hasText: "A useful checklist item" })).toBeVisible();
  } finally { await context.close(); }
});

test("rich editor formatting, links and history work without submitting the article", async ({ page }) => {
  await session(page, { id: 1, name: "Admin", is_admin: true });
  let writes = 0;
  await page.route("**/api/v1/admin/blog**", route => {
    if (route.request().method() !== "GET") writes++;
    return route.fulfill({ json: { data: [], total: 0, last_page: 1 } });
  });
  await page.goto("/admin/blog");
  const content = page.getByRole("textbox", { name: "Article content", exact: true });
  await content.fill("A useful paragraph to format with the article editing toolbar.");
  await content.press("Control+A");
  await page.getByRole("button", { name: "Bold", exact: true }).click();
  await expect(content.locator("strong")).toContainText("A useful paragraph");
  await page.getByLabel("Text style", { exact: true }).selectOption("h2");
  await expect(content.locator("h2")).toHaveCount(1);
  await page.getByLabel("Text style", { exact: true }).selectOption("p");
  await page.getByRole("button", { name: "Bullet list", exact: true }).click();
  await expect(content.locator("ul li").first()).toContainText("A useful paragraph");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(content.locator("ul")).toHaveCount(0);
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(content.locator("ul li").first()).toContainText("A useful paragraph");
  await content.press("Control+A");
  await page.getByRole("button", { name: "Insert or edit link", exact: true }).click();
  await page.getByLabel("Link address", { exact: true }).fill("javascript:alert(1)");
  await page.getByRole("button", { name: "Apply link", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Enter an https://" })).toBeVisible();
  await page.getByLabel("Link address", { exact: true }).fill("https://mafolder.com/how-it-works");
  await page.getByRole("button", { name: "Apply link", exact: true }).click();
  await expect(content.locator("a")).toHaveAttribute("href", "https://mafolder.com/how-it-works");
  expect(writes).toBe(0);
});


for (const width of [390, 1440]) {
  test(`tables, image uploads and file attachments survive editing and preview at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await session(page, { id: 1, name: "Admin", is_admin: true });
    const imageId = "c9d2c994-e0f6-442b-93d1-a005180f6f27";
    const fileId = "2daaa1c5-c203-4a4a-918f-897001801542";
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRmkAAAAASUVORK5CYII=", "base64");
    let saved;
    let uploads = 0;
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    await page.route("**/api/v1/admin/blog**", route => {
      if (route.request().method() === "GET") return route.fulfill({ json: { data: [], total: 0, last_page: 1 } });
      saved = route.request().postDataJSON();
      return route.fulfill({ status: 201, json: { data: { ...saved, id: 2, slug: "a-media-guide", published_at: null } } });
    });
    await page.route("**/api/v1/admin/blog/assets/*", route => route.fulfill({ contentType: "image/png", body: png }));
    await page.route("**/api/v1/admin/blog/assets", async route => {
      expect(route.request().headers()["content-type"]).toContain("multipart/form-data; boundary=");
      uploads++;
      const image = uploads === 1;
      if (image) await gate;
      return route.fulfill({ status: 201, json: { data: { id: image ? imageId : fileId, kind: image ? "image" : "file", name: image ? "project-overview.png" : "notes.txt", size: image ? png.length : 12, width: image ? 40 : null, height: image ? 30 : null } } });
    });
    try {
      await page.goto("/admin/blog");
      await page.getByLabel("Title", { exact: true }).fill("A media guide");
      await page.getByLabel("Excerpt", { exact: true }).fill(article.excerpt);
      const content = page.getByRole("textbox", { name: "Article content", exact: true });
      await content.fill(article.excerpt);
      await page.getByLabel("Choose blog images", { exact: true }).setInputFiles({ name: "project-overview.png", mimeType: "image/png", buffer: png });
      await expect(page.getByRole("button", { name: "Save draft", exact: true })).toBeDisabled();
      release();
      await expect(content.locator("img")).toHaveAttribute("data-blog-asset", imageId);
      await content.locator("img").click();
      await page.getByLabel("Image description (alt text)", { exact: true }).fill("Project overview diagram");
      await expect(content.locator("img")).toHaveAttribute("alt", "Project overview diagram");
      await page.getByLabel("Choose blog attachments", { exact: true }).setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("project text") });
      await expect(content.locator("[data-blog-attachment]")).toContainText("notes.txt");
      await content.locator("p").last().click();
      await page.getByRole("button", { name: "Insert table", exact: true }).click();
      await expect(content.locator("table tr")).toHaveCount(3);
      await page.getByLabel("Table action", { exact: true }).selectOption("addRowAfter");
      await expect(content.locator("table tr")).toHaveCount(4);
      await page.getByLabel("Table action", { exact: true }).selectOption("addColumnAfter");
      await expect(content.locator("table tr").first().locator("th,td")).toHaveCount(4);
      await content.locator("table td").first().click();
      await page.keyboard.type("Project value");
      await page.getByRole("button", { name: "Preview content", exact: true }).click();
      await expect(page.getByRole("region", { name: "Article table", exact: true })).toContainText("Project value");
      await expect(page.getByRole("img", { name: "Project overview diagram", exact: true })).toHaveAttribute("src", new RegExp(`/admin/blog/assets/${imageId}$`));
      await expect(page.getByRole("link").filter({ hasText: "notes.txt" })).toHaveAttribute("href", new RegExp(`/admin/blog/assets/${fileId}$`));
      if (width === 390) await page.screenshot({ path: test.info().outputPath("media-editor-mobile.png"), fullPage: true });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.getByRole("button", { name: "Edit content", exact: true }).click();
      await page.getByRole("button", { name: "Save draft", exact: true }).click();
      await expect(page.getByRole("status").filter({ hasText: "Draft saved" })).toBeVisible();
      expect(uploads).toBe(2);
      expect(saved.content).toContain(imageId);
      expect(saved.content).toContain(fileId);
      expect(saved.content).toContain('"type":"table"');
    } finally { release(); }
  });
}

test("public tables, image alt text and attachment links are in the server HTML", async ({ browser, baseURL }) => {
  const imageId = "c9d2c994-e0f6-442b-93d1-a005180f6f27";
  const fileId = "2daaa1c5-c203-4a4a-918f-897001801542";
  const cell = (type, text) => ({ type, content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
  records[0] = { ...article, content_format: "tiptap", content: JSON.stringify({ type: "doc", content: [
    { type: "image", attrs: { assetId: imageId, alt: "Project overview", width: 40, height: 30 } },
    { type: "table", content: [{ type: "tableRow", content: [cell("tableHeader", "Name"), cell("tableHeader", "Format")] }, { type: "tableRow", content: [cell("tableCell", "Project notes"), cell("tableCell", "PDF")] }] },
    { type: "attachment", attrs: { assetId: fileId, name: "project-notes.pdf", size: 1234 } },
  ] }) };
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  try {
    const page = await context.newPage();
    await page.route("**/api/v1/blog/assets/*", route => route.fulfill({ status: 204 }));
    await page.goto(new URL(`/blog/${article.slug}`, baseURL).href);
    await expect(page.getByRole("columnheader", { name: "Name", exact: true })).toBeVisible();
    await expect(page.getByRole("cell", { name: "Project notes", exact: true })).toBeVisible();
    await expect(page.getByRole("img", { name: "Project overview", exact: true })).toHaveAttribute("src", new RegExp(`/api/v1/blog/assets/${imageId}$`));
    await expect(page.getByRole("link").filter({ hasText: "project-notes.pdf" })).toHaveAttribute("href", new RegExp(`/api/v1/blog/assets/${fileId}$`));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally { await context.close(); }
});
