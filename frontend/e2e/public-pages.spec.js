import { test, expect } from "@playwright/test";
import { publisherConfig } from "../src/lib/advertising.js";

test.beforeEach(async ({ page }) => {
  await page.route("https://pagead2.googlesyndication.com/**", route => route.fulfill({ contentType: "application/javascript", body: "/* AdSense stub for local tests */" }));
});
test.setTimeout(30000);

test("public information pages have metadata, working footer links, and responsive layouts", async ({ page }) => {
  for (const [path, heading] of [["about", "About us"], ["contact", "Contact us"], ["terms", "Terms of Service"], ["privacy", "Privacy Policy"]]) {
    await page.goto(`/${path}`);
    await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    await expect(page).toHaveTitle(new RegExp(heading, "i"));
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `http://localhost:3000/${path}`);
    await expect(page.getByRole("navigation", { name: "Resources" }).getByRole("link", { name: heading, exact: true })).toHaveAttribute("href", `/${path}`);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.goto("/contact");
  await expect(page.getByRole("link", { name: "contact@mafolder.com" })).toHaveAttribute("href", "mailto:contact@mafolder.com");
  await page.screenshot({ path: "test-results/contact-mobile.png", fullPage: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: "test-results/contact-desktop.png", fullPage: true });
  const publisher = publisherConfig();
  expect((await page.request.get("/ads.txt")).status()).toBe(publisher ? 200 : 404);
  await expect(page.locator('script[src*="googlesyndication"]')).toHaveCount(publisher ? 1 : 0);
});

test("contact form stores a real message and confirms receipt", async ({ page }) => {
  await page.goto("/contact");
  await page.getByLabel("Your name").fill("Browser test visitor");
  await page.getByLabel("Email address", { exact: true }).fill("browser-test@example.com");
  await page.getByLabel("Topic", { exact: true }).selectOption("feedback");
  await page.getByLabel("Message", { exact: true }).fill("This is a local browser test of the contact inbox.");
  const saved = page.waitForResponse((response) => response.url().endsWith("/api/v1/contact") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Send message", exact: true }).click();
  expect((await saved).status()).toBe(201);
  await expect(page.getByRole("status")).toContainText("Message received");
});
