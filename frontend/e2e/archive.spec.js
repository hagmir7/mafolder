import { test, expect } from "@playwright/test";

async function mockTransfer(page, archiveState) {
  let state = archiveState;
  let authorizations = 0;
  await page.route("**/sanctum/csrf-cookie", (route) => route.fulfill({ status: 204 }));
  await page.route("**/api/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/auth/me")) return route.fulfill({ status: 401, json: { message: "Unauthenticated." } });
    if (path.endsWith("/archive") && !path.endsWith("/downloads/archive")) {
      if (route.request().method() === "POST") state = { state: "ready", delayed: false };
      return route.fulfill({ json: state });
    }
    if (path.endsWith("/downloads/archive")) {
      authorizations++;
      return route.fulfill({ status: 503, json: { message: "Download temporarily unavailable. Please retry." } });
    }
    return route.fulfill({ json: { data: {
      title: "Archive test", state: "ready", expires_at: "2099-01-01T00:00:00Z",
      download_count: 0, download_limit: null,
      files: [{ id: "example", name: "example.txt", size: 12, state: "ready", mime: "text/plain" }],
    } } });
  });
  return () => authorizations;
}

for (const state of ["failed", "queued"]) {
  test(`${state} archive shows a retry and authorizes exactly once after becoming ready`, async ({ page }) => {
    const authorizations = await mockTransfer(page, { state, delayed: state === "queued" });
    await page.goto("/t/archive-test");
    if (state === "failed") await expect(page.getByRole("alert").filter({ hasText: "ZIP preparation failed" })).toBeVisible();
    else await expect(page.getByRole("status")).toContainText("longer than usual");
    await page.getByRole("button", { name: "Retry ZIP preparation" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Download temporarily unavailable" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Download ZIP", exact: true })).toBeEnabled();
    expect(authorizations()).toBe(1);
    await page.reload();
    await expect(page.getByRole("button", { name: "Download ZIP", exact: true })).toBeVisible();
    expect(authorizations()).toBe(1);
  });
}
