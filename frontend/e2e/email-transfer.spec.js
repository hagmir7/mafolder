import { test, expect } from "@playwright/test";

async function mockEmailTransfer(page, mode = "verified", deliveryMode = "immediate") {
  let verified = mode === "verified";
  let deliveries = 0;
  let verifications = 0;
  let uploaded = false;
  let deliveryChecks = 0;
  const user = { id: 1, name: "Email sender", email: "verified-sender@example.test", get email_verified_at() { return verified ? "2026-01-01" : null; } };
  const transfer = { id: "email-transfer", token: "public-email-transfer", title: "email.txt", state: "ready", files: [{ id: "email-file", state: "pending" }] };
  await page.route("**/sanctum/csrf-cookie", route => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/**", route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/auth/me")) return route.fulfill(mode === "guest" ? { status: 401, json: { message: "Unauthenticated." } } : { json: { user, storage_bytes: 0, quota_bytes: 20000000000 } });
    if (path.endsWith("/auth/verification-notification")) { verifications++; verified = true; return route.fulfill({ json: { message: "Verification email sent." } }); }
    if (path.endsWith("/capabilities")) return route.fulfill({ json: { max_files: 100, max_bytes: 10737418240, max_file_bytes: 5368709120, multipart_threshold: 8388608, chunk_bytes: 8388608, default_days: 7 } });
    if (path.endsWith("/transfers")) return route.fulfill({ status: 201, json: { data: transfer } });
    if (path.endsWith("/init")) return route.fulfill({ json: { method: "PUT", url: new URL("/email-test-upload", page.url()).href, headers: {} } });
    if (path.endsWith("/finalize")) { uploaded = true; return route.fulfill({ json: { data: transfer } }); }
    if (path.endsWith("/email") && route.request().method() === "POST") {
      expect(uploaded).toBe(true);
      expect(route.request().postDataJSON()).toEqual({ to: "recipient@example.test" });
      deliveries++;
      if (deliveryMode === "failure" && deliveries === 1) return route.fulfill({ status: 503, json: { id: "delivery-id", to: "recipient@example.test", state: "failed", message: "The email server could not accept your message. Please retry." } });
      const waiting = deliveryMode === "waiting" && deliveries === 1;
      return route.fulfill({ status: waiting ? 202 : 200, json: { id: "delivery-id", to: "recipient@example.test", state: waiting ? "queued" : "sent" } });
    }
    if (path.endsWith("/email/delivery-id")) { deliveryChecks++; return route.fulfill({ json: { id: "delivery-id", to: "recipient@example.test", state: deliveryMode === "waiting" && deliveries === 1 ? "queued" : "sent" } }); }
    if (path.endsWith("/transfers/email-transfer")) return route.fulfill({ json: { data: transfer } });
    return route.fulfill({ json: { complete: true } });
  });
  await page.route("**/email-test-upload", route => route.fulfill({ status: 200, headers: { ETag: '"email-test"' } }));
  return { deliveries: () => deliveries, verifications: () => verifications, deliveryChecks: () => deliveryChecks };
}

test("guest sees the public guide and sign-in options without an email form", async ({ page }) => {
  await mockEmailTransfer(page, "guest");
  await page.goto("/send-by-email");
  await expect(page.getByRole("heading", { name: "Send files by email.", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Log in", exact: true }).last()).toHaveAttribute("href", "/login?next=%2Fsend-by-email");
  await expect(page.getByLabel("To email", { exact: true })).toHaveCount(0);
});

test("verification is required before uploading and can be checked again", async ({ page }) => {
  const state = await mockEmailTransfer(page, "unverified");
  await page.goto("/send-by-email");
  await expect(page.getByRole("heading", { name: "Verify your email first" })).toBeVisible();
  await expect(page.getByLabel("Choose files")).toHaveCount(0);
  await page.getByRole("button", { name: "Send verification email", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Verification email sent.");
  await page.getByRole("button", { name: "Check verification", exact: true }).click();
  await expect(page.getByLabel("From email")).toHaveValue("verified-sender@example.test");
  expect(state.verifications()).toBe(1);
});

for (const width of [390, 1440]) {
  test(`verified sender uploads and emails one link at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    const state = await mockEmailTransfer(page);
    await page.goto("/send-by-email");
    const from = page.getByLabel("From email");
    await expect(from).toHaveValue("verified-sender@example.test");
    await expect(from).toHaveAttribute("readonly", "");
    const send = page.getByRole("button", { name: "Send transfer link", exact: true });
    await expect(send).toBeDisabled();
    await page.getByLabel("To email", { exact: true }).fill("recipient@example.test");
    await page.getByLabel("Choose files").setInputFiles({ name: "email.txt", mimeType: "text/plain", buffer: Buffer.from("email fixture") });
    await page.getByRole("button", { name: "Create a transfer", exact: true }).click();
    await expect(send).toBeEnabled();
    await send.click();
    await expect(page.getByRole("status").filter({ hasText: "Email sent to recipient@example.test" })).toBeVisible();
    await expect(send).toBeDisabled();
    expect(state.deliveries()).toBe(1);
    expect(state.deliveryChecks()).toBe(0);
    await expect(page.getByLabel("To email", { exact: true })).toHaveValue("recipient@example.test");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `../.cache/workspace-preview/email-${width}.png`, fullPage: true });
  });
}

async function uploadEmailFixture(page) {
  await page.goto("/send-by-email");
  await page.getByLabel("To email", { exact: true }).fill("recipient@example.test");
  await page.getByLabel("Choose files").setInputFiles({ name: "email.txt", mimeType: "text/plain", buffer: Buffer.from("email fixture") });
  await page.getByRole("button", { name: "Create a transfer", exact: true }).click();
  await expect(page.getByRole("button", { name: "Send transfer link", exact: true })).toBeEnabled();
}

test("a waiting delivery can be sent immediately without uploading again", async ({ page }) => {
  const state = await mockEmailTransfer(page, "verified", "waiting");
  await uploadEmailFixture(page);
  await page.getByRole("button", { name: "Send transfer link", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Select Send now" })).toBeVisible();
  await page.getByRole("button", { name: "Send now", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Email sent to recipient@example.test" })).toBeVisible();
  expect(state.deliveries()).toBe(2);
});

test("a failed SMTP attempt shows a retry without another upload", async ({ page }) => {
  const state = await mockEmailTransfer(page, "verified", "failure");
  await uploadEmailFixture(page);
  await page.getByRole("button", { name: "Send transfer link", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "could not accept your message" })).toBeVisible();
  await page.getByRole("button", { name: "Retry email", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Email sent to recipient@example.test" })).toBeVisible();
  expect(state.deliveries()).toBe(2);
});

test("public email guide and metadata are readable without JavaScript", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(`${baseURL}/send-by-email`);
  await expect(page).toHaveTitle("Send Large Files by Email | MaFolder");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/send-by-email$/);
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", /\/send-by-email$/);
  await expect(page.getByRole("heading", { name: "How to send large files by email" })).toBeVisible();
  const graph = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
  expect(graph["@graph"].some(item => item["@type"] === "BreadcrumbList")).toBe(true);
  expect(await page.content()).not.toContain("verified-sender@example.test");
  await context.close();
});
