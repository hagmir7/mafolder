import { test, expect } from "@playwright/test";

test.setTimeout(30000);

async function mockSession(page) {
  await page.route("https://pagead2.googlesyndication.com/**", route => route.fulfill({ body: "" }));
  await page.route("**/sanctum/csrf-cookie", route => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/auth/me", route => route.fulfill({ json: { user: null } }));
}
async function mockTransfer(page, status = 200) {
  await mockSession(page);
  await page.route("**/api/v1/public/report-test", route => route.fulfill({ status, json: status === 200 ? {
    state: "ready", data: { title: "Project files", state: "ready", expires_at: "2099-01-01T00:00:00Z", download_count: 0, files: [
      { id: "file-1", name: "first.txt", relative_path: "project/first.txt", size: 42, mime: "text/plain" },
      { id: "file-2", name: "second.txt", size: 64, mime: "text/plain" },
    ] },
  } : { message: "Password required" } }));
  await page.route("**/api/v1/public/report-test/archive", route => route.fulfill({ json: { state: "none" } }));
}
async function fillPublicReport(page) {
  await page.getByLabel("Your name", { exact: true }).fill("Test reporter");
  await page.getByLabel("Email address", { exact: true }).fill("reporter@example.test");
  await page.getByLabel("Public transfer URL", { exact: true }).fill("https://mafolder.com/t/report-test?tracking=removed#secret");
  await page.getByLabel("File name or folder path (optional)").fill("project/first.txt");
  await page.getByLabel("Report details", { exact: true }).fill("This file contains a phishing page impersonating my company.");
}

test("abuse policy renders without JavaScript, has canonical metadata and is linked from footer", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto(new URL("/abuse", baseURL).href);
    await expect(page.getByRole("heading", { level: 1, name: "Abuse & DMCA", exact: true })).toBeVisible();
    await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute("href", /\/abuse$/);
    await expect(page.locator('head meta[name="description"]')).toHaveAttribute("content", /Report harmful files/);
    await expect(page.locator('head meta[property="og:url"]')).toHaveAttribute("content", /\/abuse$/);
    await expect(page.getByRole("heading", { name: "Copyright and DMCA notices" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Appeals and counter-notices" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Resources", exact: true }).getByRole("link", { name: "Abuse & DMCA" })).toHaveAttribute("href", "/abuse");
  } finally { await context.close(); }
});

for (const type of ["abuse", "copyright"]) {
  test(`public ${type} report submits to moderation with a clean share URL on mobile`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await mockSession(page);
    let body;
    await page.route("**/api/v1/contact", route => { body = route.request().postDataJSON(); return route.fulfill({ status: 201, json: { message: "Received" } }); });
    await page.goto("/abuse");
    await fillPublicReport(page);
    await page.getByLabel("Report type", { exact: true }).selectOption(type);
    await page.getByRole("button", { name: "Submit report", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Report received");
    expect(body.topic).toBe(type);
    expect(body.email).toBe("reporter@example.test");
    expect(body.message).toContain("Transfer URL: https://mafolder.com/t/report-test\nFile: project/first.txt");
    expect(body.message).not.toContain("tracking");
    expect(body.message).not.toContain("#secret");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test("invalid management links stay local and rate-limited reports can be retried", async ({ page }) => {
  await mockSession(page);
  let attempts = 0;
  await page.route("**/api/v1/contact", route => { attempts++; return route.fulfill({ status: attempts === 1 ? 429 : 201, json: { message: "Received" } }); });
  await page.goto("/abuse");
  await fillPublicReport(page);
  await page.getByLabel("Public transfer URL", { exact: true }).fill("https://mafolder.com/manage/private-key");
  await page.getByRole("button", { name: "Submit report", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "public transfer link" })).toBeVisible();
  expect(attempts).toBe(0);
  await page.getByLabel("Public transfer URL", { exact: true }).fill("https://mafolder.com/t/report-test");
  await page.getByRole("button", { name: "Submit report", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "wait a minute" })).toBeVisible();
  await expect(page.getByLabel("Report details", { exact: true })).not.toBeEmpty();
  await page.getByRole("button", { name: "Submit report", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Report received");
});

test("reporting a specific file preserves its identity, prevents duplicate submits and never downloads it", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await mockTransfer(page);
  let body;
  let submissions = 0;
  let downloads = 0;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route("**/downloads/**", route => { downloads++; return route.abort(); });
  await page.route("**/api/v1/public/report-test/reports", async route => {
    submissions++;
    body = route.request().postDataJSON();
    await gate;
    return route.fulfill({ status: 201, json: { received: true } });
  });
  try {
    await page.goto("/t/report-test");
    await page.getByRole("button", { name: "Report this file: project/first.txt", exact: true }).click();
    await expect(page.getByLabel("Reason", { exact: true })).toBeFocused();
    await page.getByLabel("Reason", { exact: true }).fill("This file is being used for a phishing scam.");
    await page.getByRole("button", { name: "Submit report", exact: true }).click();
    await expect(page.getByRole("button", { name: "Submitting...", exact: true })).toBeDisabled();
    release();
    await expect(page.getByRole("status")).toContainText("received for review");
    expect(submissions).toBe(1);
    expect(body.reason).toContain("File: project/first.txt\nFile ID: file-1");
    expect(body.reason).not.toContain("second.txt");
    expect(body.email).toBeNull();
    expect(downloads).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally { release(); }
});

test("whole-transfer report can recover from failure and cancel", async ({ page }) => {
  await mockTransfer(page);
  await page.route("**/api/v1/public/report-test/reports", route => route.fulfill({ status: 500, json: { message: "Please try again" } }));
  await page.goto("/t/report-test");
  await page.getByRole("button", { name: "Report this transfer", exact: true }).click();
  await page.getByLabel("Reason", { exact: true }).fill("This transfer is sharing stolen information.");
  await page.getByRole("button", { name: "Submit report", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Please try again" })).toBeVisible();
  await expect(page.getByLabel("Reason", { exact: true })).toHaveValue("This transfer is sharing stolen information.");
  await expect(page.getByRole("button", { name: "Submit report", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.locator("#transfer-report")).toHaveCount(0);
});

test("a password-protected transfer still offers reporting without unlocking", async ({ page }) => {
  await mockTransfer(page, 423);
  await page.goto("/t/report-test");
  const report = page.getByRole("link", { name: "Report this transfer", exact: true });
  await expect(report).toBeVisible();
  await report.click();
  await expect(page).toHaveURL(/\/abuse$/);
  await expect(page.getByRole("heading", { level: 1, name: "Abuse & DMCA", exact: true })).toBeVisible();
});

for (const width of [320, 390, 768, 1440]) {
  test(`long file names keep downloads accessible and repeated reports scroll to the form at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await mockTransfer(page);
    const name = "project/" + "very-long-file-name-".repeat(8) + ".pdf";
    await page.route("**/api/v1/public/report-test", route => route.fulfill({ json: {
      data: { title: "Mobile download test", state: "ready", expires_at: "2099-01-01T00:00:00Z", download_count: 0, files: Array.from({ length: 8 }, (_, index) => ({ id: `file-${index}`, name: `document-${index}.pdf`, relative_path: index === 0 ? name : `project/document-${index}.pdf`, size: 1234, mime: "application/pdf" })) },
    } }));
    await page.route("**/api/v1/public/report-test/downloads/file-0", route => route.fulfill({ status: 503, json: { message: "Test download authorization reached" } }));
    await page.goto("/t/report-test");
    const firstDownload = page.getByRole("button", { name: "Download", exact: true }).first();
    await expect(firstDownload).toBeEnabled();
    await expect(firstDownload).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (width === 390) await page.screenshot({ path: "../.cache/mobile-download/download-390.png", fullPage: true });
    await firstDownload.click();
    await expect(page.getByRole("alert").filter({ hasText: "Test download authorization reached" })).toBeVisible();
    const report = page.getByRole("button", { name: `Report this file: ${name}`, exact: true });
    await report.click();
    const heading = page.getByRole("heading", { name: "Report this file", exact: true });
    await expect(heading).toBeInViewport();
    await expect(page.getByLabel("Reason", { exact: true })).toBeFocused();
    await page.getByLabel("Reason", { exact: true }).fill("Keep my report draft while I review the file.");
    await report.click();
    await expect(heading).toBeInViewport();
    await expect(page.getByLabel("Reason", { exact: true })).toHaveValue("Keep my report draft while I review the file.");
    await page.getByRole("button", { name: "Report this transfer", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Report this transfer", exact: true })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
