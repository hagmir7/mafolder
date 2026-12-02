import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("https://pagead2.googlesyndication.com/**", route => route.fulfill({ contentType: "application/javascript", body: "/* AdSense disabled for local tests */" }));
});

test("mobile transfer creation scrolls from the submit button to upload progress", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/sanctum/csrf-cookie", (route) => route.fulfill({ status: 204 }));
  let releaseUpload;
  const uploadGate = new Promise((resolve) => { releaseUpload = resolve; });
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/capabilities")) return route.fulfill({ json: {
      max_files: 20, max_bytes: 2147483648, max_file_bytes: 1992294400,
      default_days: 1, chunk_bytes: 8388608, multipart_threshold: 33554432,
    } });
    if (path.endsWith("/auth/me")) return route.fulfill({ status: 401, json: { message: "Unauthenticated." } });
    if (path.endsWith("/transfers")) return route.fulfill({ status: 201, json: {
      data: { id: "test-transfer", token: "test-transfer-token", title: "mobile.txt", files: [{ id: "test-file", state: "pending" }] },
      management_token: "test-management-token",
    } });
    await uploadGate;
    return route.fulfill({ status: 503, json: { message: "Test upload stopped." } });
  });
  try {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "How to use MaFolder" })).toBeVisible();
    await page.getByLabel("Choose files").setInputFiles({ name: "mobile.txt", mimeType: "text/plain", buffer: Buffer.from("Mobile upload") });
    const submit = page.getByRole("button", { name: "Create a transfer", exact: true });
    await expect(submit).toBeInViewport();
    await page.evaluate(() => window.scrollTo(0, 600));
    await expect(submit).toBeInViewport();
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(200);
    await submit.click();
    const progress = page.getByLabel("Upload progress", { exact: true });
    await expect(progress).toBeVisible();
    await expect.poll(async () => {
      const box = await progress.boundingBox();
      return box && box.y >= 0 && box.y + box.height < 844;
    }).toBe(true);
    await expect(page.getByRole("status")).toContainText("Uploading your files");
    await expect(page.getByRole("progressbar", { name: "mobile.txt upload progress", exact: true })).toBeVisible();
    await expect(page.getByRole("progressbar", { name: "Overall upload progress", exact: true })).toHaveCount(0);
    await expect(page.locator("#transfer-details")).not.toBeVisible();
    await expect(page.getByRole("button", { name: "View transfer settings" })).toHaveAttribute("aria-expanded", "false");
    await page.getByRole("button", { name: "View transfer settings" }).click();
    await expect(page.locator("#transfer-details")).toBeVisible();
    await page.getByRole("button", { name: "Hide transfer settings" }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: "test-results/mobile-upload-progress.png" });
  } finally { releaseUpload(); }
});

test("complete guide explains sharing, QR transfers, and interrupted uploads", async ({ page }) => {
  await page.goto("/how-it-works");
  await expect(page.getByRole("heading", { name: "How to use MaFolder", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Transfer from your phone to your PC with a QR code" })).toBeVisible();
  await page.getByRole("link", { name: "Upload help", exact: true }).click();
  await expect(page).toHaveURL(/#troubleshooting$/);
  await expect(page.getByRole("heading", { name: "If an upload is interrupted" })).toBeInViewport();
  await expect(page.getByRole("link", { name: "Connect your phone to this PC" })).toHaveAttribute("href", "/phone-to-pc");
});
