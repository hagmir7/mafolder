import { test, expect } from "@playwright/test";

const workspacePaths = ["/dashboard", "/files", "/manage", "/settings"];
async function session(page, { signedIn = false, admin = false, delayed = false } = {}) {
  let authenticated = signedIn;
  let release;
  const ready = delayed ? new Promise(resolve => { release = resolve; }) : Promise.resolve();
  await page.route("https://pagead2.googlesyndication.com/**", route => route.fulfill({ body: "" }));
  await page.route("**/sanctum/csrf-cookie", route => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/auth/me", async route => {
    await ready;
    return route.fulfill({ json: { user: authenticated ? { id: 1, name: "Test member", email: "member@example.test", is_admin: admin, email_verified_at: "2026-12-01" } : null, storage_bytes: 12, quota_bytes: 21474836480 } });
  });
  await page.route("**/api/v1/capabilities", route => route.fulfill({ json: { max_files: 100, max_bytes: 10737418240, max_file_bytes: 5368709120, default_days: 7, chunk_bytes: 8388608, multipart_threshold: 33554432 } }));
  await page.route("**/api/v1/auth/logout", route => { authenticated = false; return route.fulfill({ status: 204 }); });
  return () => release?.();
}
async function expectWorkspaceMenu(page, signedIn = false) {
  const menu = page.getByRole("navigation", { name: "Workspace", exact: true });
  await expect(menu).toBeVisible();
  for (const path of workspacePaths) await expect(menu.locator(`a[href="${path}"]`)).toHaveCount(signedIn ? 1 : 0);
  await expect(menu.getByRole("link", { name: "New transfer", exact: true })).toHaveAttribute("href", "/");
  await expect(menu.getByRole("link", { name: "Share folder", exact: true })).toHaveAttribute("href", "/share-folder");
  await expect(page.getByRole("navigation", { name: "Main navigation", exact: true })).toHaveCount(0);
}
for (const width of [360, 390, 768, 1440]) {
  test(`guests see app navigation without account destinations at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await session(page);
    await page.goto("/security");
    await expectWorkspaceMenu(page);
    await expect(page.getByRole("link", { name: "Log in", exact: true })).toBeVisible();
    if (width >= 768) await expect(page.getByRole("link", { name: "Create free account", exact: true })).toBeVisible();
    if (width < 768) {
      const menu = page.getByRole("navigation", { name: "Workspace", exact: true });
      await menu.getByRole("link", { name: "Developer API", exact: true }).scrollIntoViewIfNeeded();
      await expect(menu.getByRole("link", { name: "Developer API", exact: true })).toBeInViewport();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if ([390, 1440].includes(width)) await page.screenshot({ path: `../.cache/public-navigation/guest-${width}.png`, fullPage: true });
  });
}
for (const width of [390, 1440]) {
  test(`signed-in members receive workspace navigation at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await session(page, { signedIn: true });
    await page.goto("/security");
    const menu = page.getByRole("navigation", { name: "Workspace", exact: true });
    await expect(menu).toBeVisible();
    for (const path of workspacePaths) await expect(menu.locator(`a[href="${path}"]`)).toHaveCount(1);
    await expect(page.getByRole("navigation", { name: "Main navigation", exact: true })).toHaveCount(0);
    await expect(menu.getByRole("link", { name: "Administration", exact: true })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
test("server-rendered app navigation and public content remain available without JavaScript", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto(new URL("/security", baseURL).href);
    await expectWorkspaceMenu(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("File sharing security and privacy");
  } finally { await context.close(); }
});
test("resolving an authenticated session preserves a guest's in-progress file selection", async ({ page }) => {
  const release = await session(page, { signedIn: true, delayed: true });
  try {
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Browse files", exact: true })).toBeEnabled();
    await page.getByLabel("Choose files", { exact: true }).setInputFiles({ name: "keep-me.txt", mimeType: "text/plain", buffer: Buffer.from("keep this file") });
    await page.locator('input[name="title"]').fill("Keep my transfer");
    await expectWorkspaceMenu(page);
    release();
    await expect(page.getByText("Test member", { exact: true })).toBeVisible();
    await expectWorkspaceMenu(page, true);
    await expect(page.getByText("keep-me.txt", { exact: true })).toBeVisible();
    await expect(page.locator('input[name="title"]')).toHaveValue("Keep my transfer");
  } finally { release(); }
});
test("logging out keeps app navigation and restores guest account actions", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await session(page, { signedIn: true, admin: true });
  await page.goto("/security");
  await expect(page.getByRole("navigation", { name: "Workspace", exact: true }).getByRole("link", { name: "Administration", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await expectWorkspaceMenu(page);
  await expect(page.getByRole("link", { name: "Log in", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Create free account", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Administration", exact: true })).toHaveCount(0);
});

test("a failed session check keeps account destinations hidden in the app layout", async ({ page }) => {
  await session(page);
  await page.route("**/api/v1/auth/me", route => route.fulfill({ status: 503, json: { message: "Session unavailable" } }));
  await page.goto("/security");
  await expectWorkspaceMenu(page);
  await expect(page.getByRole("link", { name: "Log in", exact: true })).toBeVisible();
});
