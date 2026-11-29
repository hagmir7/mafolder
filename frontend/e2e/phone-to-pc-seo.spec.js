import { test, expect } from "@playwright/test";

test.use({ javaScriptEnabled: false });

test("phone-to-PC metadata, guide, and structured data are available without JavaScript", async ({ page }) => {
  const response = await page.goto("/phone-to-pc");
  expect(response.status()).toBe(200);
  await expect(page).toHaveTitle("Phone to PC File Transfer with QR Code | MaFolder");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Transfer files from phone to PC with a QR code");
  const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
  expect(new URL(canonical).pathname).toBe("/phone-to-pc");
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", canonical);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /Transfer files from your phone to your PC with a QR code/);
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
  const structured = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
  expect(structured["@graph"].find((entry) => entry["@type"] === "WebPage").url).toBe(canonical);
  expect(structured["@graph"].find((entry) => entry["@type"] === "BreadcrumbList").itemListElement.at(-1).item).toBe(canonical);
  await expect(page.getByRole("link", { name: "Read the step-by-step phone to PC guide" })).toHaveAttribute("href", "/how-it-works#phone-to-pc");
  await page.getByText("Do my phone and computer need the same Wi-Fi network?", { exact: true }).click();
  await expect(page.getByText(/Both devices need internet access, but they can use different networks/)).toBeVisible();
});
