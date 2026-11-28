import { test, expect } from "@playwright/test";
test("CSRF cookie is readable at the frontend and missing token is rejected", async ({
  page,
}) => {
  const initialSession = page.waitForResponse((r) =>
    r.url().endsWith("/api/v1/auth/me"),
  );
  await page.goto("/register");
  await initialSession;
  const result = await page.evaluate(async () => {
    const base = "http://localhost:8000";
    await fetch(base + "/sanctum/csrf-cookie", { credentials: "include" });
    const token = decodeURIComponent(
      document.cookie
        .split("; ")
        .find((v) => v.startsWith("XSRF-TOKEN="))
        ?.split("=")
        .slice(1)
        .join("=") || "",
    );
    const call = async (header) => {
      const r = await fetch(base + "/api/v1/auth/login", {
        method: "POST",
        credentials: "include",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          ...header,
        },
        body: JSON.stringify({
          email: "missing@example.test",
          password: "wrong",
        }),
      });
      return { status: r.status, message: (await r.json()).message };
    };
    const valid = await call({ "X-XSRF-TOKEN": token });
    const invalid = await call({});
    return { hasToken: !!token, without: invalid, with: valid };
  });
  expect(result.hasToken).toBe(true);
  expect(result.without.status).toBe(419);
  expect(result.with.status, JSON.stringify(result)).toBe(422);
});
