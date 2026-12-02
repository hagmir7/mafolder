import { test, expect } from "@playwright/test";

test("www permanently redirects to HTTPS apex while preserving path and query", async ({ request }) => {
  const response = await request.get("/send-by-email?next=%2Fdashboard&source=email", {
    headers: { Host: "www.mafolder.com" },
    maxRedirects: 0,
  });
  expect(response.status()).toBe(308);
  const destination = new URL(response.headers().location);
  expect(destination.origin).toBe("https://mafolder.com");
  expect(destination.pathname).toBe("/send-by-email");
  expect(destination.searchParams.get("next")).toBe("/dashboard");
  expect(destination.searchParams.get("source")).toBe("email");
});

test("www redirects nested transfer paths and apex requests do not loop", async ({ request }) => {
  const response = await request.get("/t/example-transfer?source=qr", { headers: { Host: "www.mafolder.com" }, maxRedirects: 0 });
  expect(response.status()).toBe(308);
  expect(response.headers().location).toBe("https://mafolder.com/t/example-transfer?source=qr");
  const apex = await request.get("/", { headers: { Host: "mafolder.com" }, maxRedirects: 0 });
  expect(apex.status()).toBe(200);
  expect(apex.headers().location).toBeUndefined();
});
