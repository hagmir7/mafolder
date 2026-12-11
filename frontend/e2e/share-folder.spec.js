import { test, expect } from "@playwright/test";
import { mkdir, writeFile, unlink, rmdir } from "node:fs/promises";
import path from "node:path";

const fixture = path.resolve("test-results/folder-fixture/Project");
test.beforeAll(async () => {
  for (const folder of ["docs", "photos"]) {
    await mkdir(path.join(fixture, folder), { recursive: true });
    await writeFile(path.join(fixture, folder, "report.txt"), "folder contents");
  }
});
test.afterAll(async () => {
  for (const folder of ["docs", "photos"]) {
    await unlink(path.join(fixture, folder, "report.txt"));
    await rmdir(path.join(fixture, folder));
  }
  await rmdir(fixture);
});
async function mockUploads(page, limit = 20) {
  let creation;
  await page.route("https://pagead2.googlesyndication.com/**", route => route.fulfill({ contentType: "application/javascript", body: "/* disabled for tests */" }));
  await page.route("**/sanctum/csrf-cookie", route => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/**", route => {
    const endpoint = new URL(route.request().url()).pathname;
    if (endpoint.endsWith("/auth/me")) return route.fulfill({ json: { user: null } });
    if (endpoint.endsWith("/capabilities")) return route.fulfill({ json: { max_files: limit, max_bytes: 5368709120, max_file_bytes: 5368709120, chunk_bytes: 8388608, multipart_threshold: 33554432, default_days: 1 } });
    if (endpoint.endsWith("/transfers")) {
      creation = route.request().postDataJSON();
      return route.fulfill({ status: 201, json: { data: { id: "folder-transfer", title: "Project", token: "folder-token", files: creation.files.map((file, i) => ({ ...file, id: `folder-file-${i}`, state: "pending" })) }, management_token: "folder-management" } });
    }
    if (endpoint.endsWith("/init")) return route.fulfill({ json: { method: "PUT", url: new URL("/folder-test-upload", page.url()).href, headers: {} } });
    return route.fulfill({ json: { complete: true } });
  });
  await page.route("**/folder-test-upload", route => route.fulfill({ status: 200, headers: { ETag: '"folder-test"' } }));
  return () => creation;
}
for (const width of [390, 1440]) {
  test(`folder picker preserves nested paths and completes transfer at ${width}px`, async ({ page }) => {
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.setViewportSize({ width, height: 900 });
    const creation = await mockUploads(page);
    await page.goto("/share-folder");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Share Folders Online for Free");
    await expect(page.getByRole("button", { name: "Browse folder", exact: true })).toBeEnabled();
    await page.getByLabel("Choose folder", { exact: true }).setInputFiles(fixture);
    await expect(page.getByText("Project/docs/report.txt", { exact: true })).toBeVisible();
    await expect(page.getByText("Project/photos/report.txt", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `../.cache/folder-preview/folder-${width}.png`, fullPage: true });
    await page.getByRole("button", { name: "Create a transfer", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/ready/i);
    expect(creation().files.map(file => file.relative_path).sort()).toEqual(["Project/docs/report.txt", "Project/photos/report.txt"]);
    expect(errors).toEqual([]);
  });
}
test("folder limits prevent transfer creation and ZIP fallback is available", async ({ page }) => {
  const creation = await mockUploads(page, 1);
  await page.goto("/share-folder");
  await expect(page.getByRole("button", { name: "Browse folder", exact: true })).toBeEnabled();
  await page.getByLabel("Choose folder", { exact: true }).setInputFiles(fixture);
  await expect(page.getByRole("alert").filter({ hasText: "Too many files" })).toBeVisible();
  expect(creation()).toBeUndefined();
  await page.getByLabel("Choose ZIP folder").setInputFiles({ name: "Project.zip", mimeType: "application/zip", buffer: Buffer.from("zip fixture") });
  await expect(page.getByText("Project.zip", { exact: true })).toBeVisible();
});
test("folder SEO content is available without JavaScript", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto(new URL("/share-folder", baseURL).href);
    await expect(page).toHaveTitle("Share Folders Online for Free | MaFolder");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    expect(new URL(canonical).pathname).toBe("/share-folder");
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", canonical);
    await expect(page.locator('meta[name="keywords"]')).toHaveAttribute("content", /share folder online.*send folder online.*transfer folder.*share large folders/);
    await expect(page.getByRole("heading", { name: "Folder sharing questions" })).toBeVisible();
    for (const name of ["Share File", "Transfer Files", "Send Large Files"]) await expect(page.getByRole("navigation", { name: "Related sharing tools" }).getByRole("link", { name, exact: true })).toBeVisible();
    const graph = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
    expect(graph["@graph"][0].url).toBe(canonical);
  } finally { await context.close(); }
});

test("Browse folder prefers the modern read-only picker", async ({ page }) => {
  await page.addInitScript(() => {
    window.showDirectoryPicker = async options => {
      window.__folderPickerOptions = options;
      return { kind: "directory", name: "PastedProject", async *values() {
        yield { kind: "directory", name: "docs", async *values() {
          yield { kind: "file", name: "report.txt", async getFile() { return new File(["contents"], "report.txt"); } };
        } };
      } };
    };
  });
  await mockUploads(page);
  await page.goto("/share-folder");
  await page.getByRole("button", { name: "Browse folder", exact: true }).click();
  await expect(page.getByText("PastedProject/docs/report.txt", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.__folderPickerOptions)).toEqual({ mode: "read" });
});
test("cancelling the modern picker leaves the selection unchanged", async ({ page }) => {
  await page.addInitScript(() => { window.showDirectoryPicker = async () => { throw new DOMException("Cancelled", "AbortError"); }; });
  const creation = await mockUploads(page);
  await page.goto("/share-folder");
  await page.getByRole("button", { name: "Browse folder", exact: true }).click();
  await expect(page.getByRole("button", { name: "Browse folder", exact: true })).toBeEnabled();
  await expect(page.getByRole("alert").filter({ hasText: "Cancelled" })).toHaveCount(0);
  expect(creation()).toBeUndefined();
});
test("files can be pasted without starting an upload or intercepting form fields", async ({ page }) => {
  const creation = await mockUploads(page);
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Browse files", exact: true })).toBeEnabled();
  await page.evaluate(() => {
    const clipboard = new DataTransfer();
    clipboard.items.add(new File(["copied screenshot"], "pasted.png", { type: "image/png" }));
    document.body.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: clipboard }));
  });
  await expect(page.getByText("pasted.png", { exact: true })).toBeVisible();
  await page.locator('textarea[name="message"]').evaluate(field => {
    const clipboard = new DataTransfer();
    clipboard.items.add(new File(["unwanted"], "ignore.txt"));
    field.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: clipboard }));
  });
  await expect(page.getByText("ignore.txt", { exact: true })).toHaveCount(0);
  expect(creation()).toBeUndefined();
});
test("pasted folder entries preserve subfolders and unsupported pastes show a fallback", async ({ page }) => {
  const creation = await mockUploads(page);
  await page.goto("/share-folder");
  await expect(page.getByRole("button", { name: "Browse folder", exact: true })).toBeEnabled();
  await page.evaluate(() => {
    const entry = { name: "ClipboardFolder", isDirectory: true, createReader() { let done = false; return { readEntries(resolve) {
      if (done) return resolve([]);
      done = true;
      resolve([{ name: "nested", isDirectory: true, createReader() { let read = false; return { readEntries(resolve) {
        if (read) return resolve([]);
        read = true;
        resolve([{ name: "file.txt", isFile: true, file(resolve) { resolve(new File(["contents"], "file.txt")); } }]);
      } }; } }]);
    } }; } };
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", { value: { items: [{ kind: "file", webkitGetAsEntry: () => entry }], files: [] } });
    document.body.dispatchEvent(event);
  });
  await expect(page.getByText("ClipboardFolder/nested/file.txt", { exact: true })).toBeVisible();
  expect(creation()).toBeUndefined();
  await page.evaluate(() => {
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", { value: { items: [{ kind: "file", webkitGetAsEntry: () => null }], files: [] } });
    document.body.dispatchEvent(event);
  });
  await expect(page.getByRole("alert").filter({ hasText: "Your browser cannot paste this folder" })).toBeVisible();
});
