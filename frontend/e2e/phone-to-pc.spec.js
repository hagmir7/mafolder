import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import jsQR from "jsqr";

async function openConnection(page) {
  await page.goto("/phone-to-pc");
  const created = page.waitForResponse((response) => response.request().method() === "POST" && response.url().endsWith("/api/v1/device-sessions"));
  await page.getByRole("button", { name: "Show QR code", exact: true }).click();
  const response = await created;
  expect(response.status()).toBe(201);
  const session = await response.json();
  await expect(page.getByLabel("Phone upload link", { exact: true })).not.toHaveValue("");
  return { session, link: await page.getByLabel("Phone upload link", { exact: true }).inputValue() };
}

test("phone scans the PC QR, uploads real bytes, and the PC opens and downloads the transfer", async ({ page, browser }) => {
  const { session, link } = await openConnection(page);
  expect(link).not.toContain(session.receiver_token);
  const pixels = await page.getByRole("img", { name: "Scan with your phone to upload to this PC" }).evaluate(async (svg) => {
    const blob = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }));
    try {
      const image = new Image();
      await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; image.src = blob; });
      const canvas = document.createElement("canvas"); canvas.width = canvas.height = 480;
      const context = canvas.getContext("2d"); context.drawImage(image, 0, 0, 480, 480);
      return Array.from(context.getImageData(0, 0, 480, 480).data);
    } finally { URL.revokeObjectURL(blob); }
  });
  expect(jsQR(new Uint8ClampedArray(pixels), 480, 480)?.data).toBe(link);
  await page.screenshot({ path: "test-results/phone-to-pc-desktop.png", fullPage: true });
  const phoneContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    const phone = await phoneContext.newPage();
    await phone.goto(link);
    await expect(phone.getByRole("heading", { name: "Send files to your PC" })).toBeVisible();
    expect(new URL(phone.url()).hash).toBe("");
    expect(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(phone.getByRole("button", { name: "Browse files", exact: true })).toBeEnabled();
    await phone.getByLabel("Choose files").setInputFiles({ name: "phone-note.txt", mimeType: "text/plain", buffer: Buffer.from("Sent from the phone to the PC.") });
    await expect(phone.getByText("phone-note.txt", { exact: true })).toBeVisible();
    await phone.getByLabel("Transfer title").fill("Files from my phone");
    await phone.getByRole("button", { name: "Send to PC", exact: true }).click();
    try {
      await expect(phone.getByText("Sent to your PC", { exact: true })).toBeVisible({ timeout: 30000 });
    } catch (error) {
      throw new Error(`Phone upload alerts: ${(await phone.getByRole("alert").allTextContents()).join("; ")}`, { cause: error });
    }
    await expect(page).toHaveURL(/\/t\/[A-Za-z0-9_-]{22}$/, { timeout: 30000 });
    await expect(page.getByRole("heading", { name: "Files from my phone" })).toBeVisible();
    await expect(page.getByText("phone-note.txt", { exact: true })).toBeVisible();
    await phone.screenshot({ path: "test-results/phone-to-pc-mobile.png", fullPage: true });
    const token = new URL(page.url()).pathname.split("/").pop();
    const metadata = await page.request.get(`http://localhost:8000/api/v1/public/${token}`);
    expect((await metadata.json()).data.download_count).toBe(0);
    const downloadEvent = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download", exact: true }).click();
    const download = await downloadEvent;
    expect(download.suggestedFilename()).toBe("phone-note.txt");
    expect(await readFile(await download.path(), "utf8")).toBe("Sent from the phone to the PC.");
    const zipEvent = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download all as ZIP", exact: true }).click();
    const zipDownload = await zipEvent;
    expect(zipDownload.suggestedFilename()).toBe("Files from my phone.zip");
    const zipBytes = await readFile(await zipDownload.path());
    expect(zipBytes.subarray(0, 4).toString("hex")).toBe("504b0304");
    expect(zipBytes.includes(Buffer.from("phone-note.txt"))).toBe(true);
    await page.reload();
    await expect(page.getByRole("button", { name: "Download ZIP", exact: true })).toBeVisible();
    const receivedUrl = page.url();
    const secondConnection = await openConnection(page);
    await phone.goto(secondConnection.link);
    await phone.getByText("Already uploaded? Send an existing guest transfer", { exact: true }).click();
    await phone.getByRole("button", { name: "Send Files from my phone", exact: true }).click();
    await expect(phone.getByText("Sent to your PC", { exact: true })).toBeVisible({ timeout: 15000 });
    await expect(page).toHaveURL(receivedUrl, { timeout: 15000 });
  } finally { await phoneContext.close(); }
});

test("PC can restore its QR after a refresh and cancel the phone connection", async ({ page, browser }) => {
  const { link, session } = await openConnection(page);
  await page.reload();
  await expect(page.getByLabel("Phone upload link", { exact: true })).toHaveValue(link);
  await page.getByRole("button", { name: "Close connection", exact: true }).click();
  await expect(page.getByRole("button", { name: "Show QR code", exact: true })).toBeVisible();
  const phoneContext = await browser.newContext();
  try {
    const phone = await phoneContext.newPage();
    const rejected = phone.waitForResponse((response) => response.url().endsWith(`/api/v1/device-sessions/${session.id}/upload`), { timeout: 30000 });
    await phone.goto(link);
    expect((await rejected).status()).toBe(404);
    await expect(phone.getByRole("heading", { name: "This phone-to-PC connection is unavailable." })).toBeVisible();
  } finally { await phoneContext.close(); }
});
