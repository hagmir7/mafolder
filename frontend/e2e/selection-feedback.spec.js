import { test, expect } from "@playwright/test";

test.setTimeout(30000);
async function setup(page, limit = 1024) {
  await page.route("https://pagead2.googlesyndication.com/**", route => route.fulfill({ body: "" }));
  await page.route("**/sanctum/csrf-cookie", route => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/auth/me", route => route.fulfill({ json: { user: null } }));
  await page.route("**/api/v1/capabilities", route => route.fulfill({ json: { max_files: 20, max_bytes: 10000, max_file_bytes: limit, default_days: 1, chunk_bytes: 8388608, multipart_threshold: 33554432 } }));
}
async function choose(page, name = "selected.txt", size = 12) {
  await page.getByLabel("Choose files", { exact: true }).setInputFiles({ name, mimeType: "text/plain", buffer: Buffer.alloc(size, "x") });
}
async function expectErrorInView(page, text) {
  const alert = page.getByRole("alert").filter({ hasText: text });
  await expect(alert).toBeInViewport();
  await expect(alert).toBeFocused();
}

for (const width of [390, 1440]) {
  test(`selection confirms file counts and repeated errors scroll into view at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await setup(page, 16);
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Browse files", exact: true })).toBeEnabled();
    await choose(page);
    await expect(page.getByRole("status")).toContainText("1 file selected. Ready to upload.");
    await choose(page, "second.txt");
    await expect(page.getByRole("status")).toContainText("2 files selected. Ready to upload.");
    await page.getByRole("button", { name: "Remove second.txt", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("1 file selected. Ready to upload.");
    for (let attempt = 0; attempt < 2; attempt++) {
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await choose(page, `oversized-${attempt}.txt`, 32);
      await expectErrorInView(page, "Each file must be at most");
      await expect(page.getByText("selected.txt", { exact: true })).toBeVisible();
      await expect(page.getByText(`oversized-${attempt}.txt`, { exact: true })).toHaveCount(0);
    }
  });
}

test("form validation scrolls to the error summary instead of leaving it above the viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page);
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Browse files", exact: true })).toBeEnabled();
  await choose(page);
  await page.locator('input[name="password"]').fill("short");
  await page.getByRole("button", { name: "Create a transfer", exact: true }).click();
  await expectErrorInView(page, "Check your password: Use at least 8 characters.");
});

test("a failed transfer request scrolls to the server error and keeps selected files", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page);
  await page.route("**/api/v1/transfers", route => route.fulfill({ status: 422, json: { message: "Transfer could not be created. Try again." } }));
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Browse files", exact: true })).toBeEnabled();
  await choose(page);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.getByRole("button", { name: "Create a transfer", exact: true }).click();
  await expectErrorInView(page, "Transfer could not be created");
  await expect(page.getByRole("status")).toContainText("1 file selected");
});

test("reduced motion keeps selection confirmation and error navigation without animations", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await setup(page, 16);
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Browse files", exact: true })).toBeEnabled();
  await choose(page);
  const confirmation = page.getByRole("status");
  await expect(confirmation).toContainText("1 file selected");
  expect(await confirmation.evaluate(element => element.getAnimations().length)).toBe(0);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await choose(page, "too-large.txt", 32);
  await expectErrorInView(page, "Each file must be at most");
});
