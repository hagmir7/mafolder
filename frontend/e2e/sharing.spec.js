import { test, expect } from "@playwright/test";
import { mkdtemp, writeFile, unlink, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import jsQR from "jsqr";
let fixture, fixtureDir;
test.beforeAll(async () => {
  fixtureDir = await mkdtemp(join(tmpdir(), "parcel-e2e-"));
  fixture = join(fixtureDir, "large.bin");
  await writeFile(fixture, Buffer.alloc(48 * 1024 ** 2, 42));
});
test.afterAll(async () => {
  if (fixture) await unlink(fixture);
  if (fixtureDir) await rmdir(fixtureDir);
});
// These tests use real private object storage, API and a queue worker. Never mock upload success.
async function create(
  page,
  {
    password = "",
    limit = "",
    large = false,
    multiple = false,
    title = `E2E delivery ${Date.now()}`,
  } = {},
) {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Browse files" }),
  ).toBeEnabled();
  await page.getByLabel("Choose files").setInputFiles(
    large
      ? fixture
      : [
          {
            name: "hello.txt",
            mimeType: "application/octet-stream",
            buffer: Buffer.from("A harmless test delivery."),
          },
        ],
  );
  if (multiple)
    await page.getByLabel("Choose files").setInputFiles([
      {
        name: "second.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("Second harmless test file."),
      },
    ]);
  await page.getByLabel("Transfer title").fill(title);
  if (password)
    await page.getByLabel("Password", { exact: false }).fill(password);
  if (limit) await page.getByLabel("Download limit").selectOption(limit);
  await page.getByRole("button", { name: "Create a transfer" }).click();
  return page;
}
async function recipient(page) {
  await expect(page.getByLabel("Transfer link", { exact: true })).toBeVisible({ timeout: 120000 });
  const link = await page.getByLabel("Transfer link", { exact: true }).inputValue();
  await page.goto(link);
  return link;
}

test("blank transfer title defaults to the first uploaded filename", async ({
  page,
}) => {
  await create(page, { title: "", multiple: true });
  await recipient(page);
  await ready(page);
  await expect(
    page.getByRole("heading", { name: "hello.txt", exact: true }),
  ).toBeVisible();
});
async function ready(page) {
  await expect(
    page.getByRole("button", { name: "Download", exact: true }).first(),
  ).toBeVisible({ timeout: 120000 });
}

test("disabled scanning releases uploads immediately and labels them as unscanned", async ({ page }) => {
  const capabilities = await page.request.get("http://localhost:8000/api/v1/capabilities");
  test.skip((await capabilities.json()).malware_scanning_enabled !== false, "This scenario requires disabled malware scanning.");
  const finalizing = page.waitForResponse((response) => response.request().method() === "POST" && /\/transfers\/[^/]+\/finalize$/.test(new URL(response.url()).pathname));
  await create(page);
  const result = await (await finalizing).json();
  expect(result.data.state).toBe("ready");
  expect(result.data.files[0].malware_scanned).toBe(false);
  await recipient(page);
  await ready(page);
  await expect(page.getByText("Not verified as malware-free", { exact: true })).toBeVisible();
  await expect(page.getByText("Malware checks completed", { exact: true })).toHaveCount(0);
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download", exact: true }).click();
  expect((await downloading).suggestedFilename()).toBe("hello.txt");
});
test("guest upload, separate management, share and storage download", async ({
  page,
}) => {
  await create(page, { multiple: true });
  await expect(
    page.getByText("Keep a separate secure copy.", { exact: false }),
  ).toBeVisible({ timeout: 120000 });
  await recipient(page);
  await ready(page);
  const download = page.waitForEvent("download");
  await expect(
    page.getByRole("button", { name: "Download", exact: true }),
  ).toHaveCount(2);
  await page
    .getByRole("button", { name: "Download", exact: true })
    .first()
    .click();
  expect((await download).suggestedFilename()).toBe("hello.txt");
  await page.getByRole("button", { name: "Prepare download as ZIP" }).click();
  await expect(
    page.getByRole("button", { name: "Download ZIP", exact: true }),
  ).toBeVisible({ timeout: 120000 });
  const archive = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download ZIP", exact: true }).click();
  expect((await archive).suggestedFilename()).toMatch(/\.zip$/);
});
test("password protected transfer", async ({ page }) => {
  await create(page, { password: "recipient-password" });
  await recipient(page);
  await expect(page.getByLabel("Transfer password")).toBeVisible({
    timeout: 120000,
  });
  await expect(
    page.getByRole("img", { name: "QR code for this transfer" }),
  ).toHaveCount(0);
  await page.getByLabel("Transfer password").fill("recipient-password");
  await page.getByRole("button", { name: "Unlock transfer" }).click();
  await ready(page);
  await expect(
    page.getByRole("img", { name: "QR code for this transfer" }),
  ).toBeVisible();
});

test("QR, copy, native share and social links use only the transfer URL without consuming downloads", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (value) => {
          window.__copiedTransferUrl = value;
        },
      },
    });
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: () => true,
    });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (data) => {
        window.__sharedTransfer = data;
      },
    });
  });
  await create(page, { limit: "1" });
  const readyLink = page.getByLabel("Transfer link", { exact: true });
  await expect(readyLink).toBeVisible({ timeout: 120000 });
  const shortLink = await readyLink.inputValue();
  expect(new URL(shortLink).pathname).toMatch(/^\/t\/[A-Za-z0-9_-]{22}$/);
  await expect(page.getByRole("img", { name: "QR code for this transfer" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Share on social media" }).getByRole("link")).toHaveCount(5);
  await page.getByRole("button", { name: "Copy link", exact: true }).click();
  expect(await page.evaluate(() => window.__copiedTransferUrl)).toBe(shortLink);
  await page.getByRole("button", { name: "More sharing options" }).click();
  expect((await page.evaluate(() => window.__sharedTransfer)).url).toBe(shortLink);
  await page.screenshot({ path: "test-results/ready-share-desktop.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: "test-results/ready-share-mobile.png", fullPage: true });
  await page.setViewportSize({ width: 1280, height: 720 });
  const link = await recipient(page);
  await ready(page);
  await page.goto(
    `${link}?management_token=must-not-share#password=must-not-share`,
  );
  await expect(page.getByLabel("Transfer link", { exact: true })).toHaveValue(
    link,
  );
  const pixels = await page
    .getByRole("img", { name: "QR code for this transfer" })
    .evaluate(async (svg) => {
      const url = URL.createObjectURL(
        new Blob([new XMLSerializer().serializeToString(svg)], {
          type: "image/svg+xml",
        }),
      );
      try {
        const image = new Image();
        await new Promise((resolve, reject) => {
          image.onload = resolve;
          image.onerror = reject;
          image.src = url;
        });
        const canvas = document.createElement("canvas");
        canvas.width = 320;
        canvas.height = 320;
        const context = canvas.getContext("2d");
        context.drawImage(image, 0, 0, 320, 320);
        return Array.from(context.getImageData(0, 0, 320, 320).data);
      } finally {
        URL.revokeObjectURL(url);
      }
    });
  expect(jsQR(new Uint8ClampedArray(pixels), 320, 320)?.data).toBe(link);
  await page.getByRole("button", { name: "Copy link", exact: true }).click();
  expect(await page.evaluate(() => window.__copiedTransferUrl)).toBe(link);
  await page.getByRole("button", { name: "More sharing options" }).click();
  expect((await page.evaluate(() => window.__sharedTransfer)).url).toBe(link);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download QR code" }).click();
  expect((await download).suggestedFilename()).toBe("mafolder-transfer-qr.svg");
  for (const name of ["WhatsApp", "Telegram", "Facebook", "X", "LinkedIn"]) {
    const button = page.getByRole("link", {
      name: `Share on ${name}`,
      exact: true,
    });
    const href = new URL(await button.getAttribute("href"));
    expect(await button.getAttribute("rel")).toContain("noreferrer");
    if (name === "WhatsApp")
      expect(href.searchParams.get("text")).toContain(link);
    else
      expect(href.searchParams.get(name === "Facebook" ? "u" : "url")).toBe(
        link,
      );
    expect(href.href).not.toContain("must-not-share");
  }
  const token = new URL(link).pathname.split("/").pop();
  const metadata = await page.request.get(
    `http://localhost:8000/api/v1/public/${token}`,
  );
  expect((await metadata.json()).data.download_count).toBe(0);
  await page.screenshot({
    path: "test-results/transfer-share-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/transfer-share-mobile.png",
    fullPage: true,
  });
});
test("download limit is enforced", async ({ page }) => {
  await create(page, { limit: "1" });
  await recipient(page);
  await ready(page);
  await page.getByRole("button", { name: "Download", exact: true }).click();
  await expect(
    page.getByText("The download limit has been reached.", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Download", exact: true }),
  ).toBeDisabled();
});
test("registered sender can rename and revoke own transfer", async ({
  page,
}) => {
  await page.goto("/register");
  await page.getByLabel("Your name").fill("E2E sender");
  await page.getByLabel("Email address").fill(`e2e-${Date.now()}@example.test`);
  await page
    .getByLabel("Password", { exact: true })
    .fill("a-secure-testing-password");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(page).toHaveURL(/dashboard/);
  await create(page);
  await expect(
    page.getByRole("link", { name: "Manage transfer", exact: true }),
  ).toBeVisible({ timeout: 120000 });
  await page
    .getByRole("link", { name: "Manage transfer", exact: true })
    .click();
  await page.getByLabel("Title", { exact: true }).fill("Renamed by sender");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(
    page.getByRole("heading", { name: "Renamed by sender" }),
  ).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Revoke access" }).click();
  await expect(page.locator("[data-transfer-state]").first()).toHaveText(
    "revoked",
  );
});
test("interrupted multipart upload resumes after original-file reselection", async ({
  page,
}) => {
  const partNumber = (address) => {
    const url = new URL(address);
    const local = url.pathname.match(/\/api\/v1\/storage\/uploads\/[^/]+\/(\d+)$/);
    return local ? Number(local[1]) : url.port === "9000" ? Number(url.searchParams.get("partNumber")) : 0;
  };
  let completedFirst = false,
    resuming = false,
    repeatedFirst = 0;
  page.on("response", (r) => {
    if (
      r.request().method() === "PUT" &&
      partNumber(r.url()) === 1 &&
      r.status() === 200
    )
      completedFirst = true;
  });
  page.on("request", (r) => {
    if (
      resuming &&
      r.method() === "PUT" &&
      partNumber(r.url()) === 1
    )
      repeatedFirst++;
  });
  await page.route((url) => partNumber(url.href) > 0, async (route) => {
    if (
      partNumber(route.request().url()) > 1
    )
      await route.abort("internetdisconnected");
    else await route.continue();
  });
  await create(page, { large: true });
  await expect.poll(() => completedFirst, { timeout: 30000 }).toBe(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.unrouteAll({ behavior: "ignoreErrors" });
  resuming = true;
  await expect(page.getByLabel("Reselect original files")).toBeEnabled();
  await page.getByLabel("Reselect original files").setInputFiles(fixture);
  await recipient(page);
  await ready(page);
  expect(repeatedFirst).toBe(0);
});
test("expired transfer cannot be downloaded", async ({ page }) => {
  test.skip(
    !process.env.E2E_EXPIRED_TOKEN,
    "Set E2E_EXPIRED_TOKEN to a transfer expired in the isolated test database.",
  );
  await page.goto(`/t/${process.env.E2E_EXPIRED_TOKEN}`);
  await expect(
    page.getByText("This transfer has expired.", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Download", exact: true }),
  ).toHaveCount(0);
});
