import test from "node:test";
import assert from "node:assert/strict";
import { api } from "../src/lib/api.js";

test("read-only API calls avoid preflight headers while writes retain CSRF protection", async (t) => {
  const requests = [];
  globalThis.document = { cookie: "XSRF-TOKEN=fixture%3Dtoken" };
  t.after(() => { delete globalThis.document; });
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push({ url, ...options });
    return url.endsWith("/sanctum/csrf-cookie")
      ? new Response(null, { status: 204 })
      : Response.json({ ok: true });
  });

  await api("auth/me");
  await api("auth/login", { method: "POST", body: { email: "fixture@example.test", password: "fixture-password" } });
  await api("transfers/example", { management: "fixture-management-token" });

  assert.equal(requests.filter(({ url }) => url.endsWith("/sanctum/csrf-cookie")).length, 1);
  assert.equal(requests[1].credentials, "include");
  assert.deepEqual(requests[1].headers, { Accept: "application/json" });
  assert.equal(requests[2].headers["X-XSRF-TOKEN"], "fixture=token");
  assert.equal(requests[2].headers["Content-Type"], "application/json");
  assert.equal(requests[2].headers["X-Requested-With"], "XMLHttpRequest");
  assert.equal(requests[3].headers["X-Management-Token"], "fixture-management-token");
});


test("multipart uploads preserve the browser boundary and retain session and CSRF headers", async (t) => {
  const requests = [];
  globalThis.document = { cookie: "XSRF-TOKEN=upload-token" };
  t.after(() => { delete globalThis.document; });
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push({ url, ...options });
    return url.endsWith("/sanctum/csrf-cookie") ? new Response(null, { status: 204 }) : Response.json({ data: { id: "test" } });
  });
  const body = new FormData();
  body.append("kind", "file"); body.append("file", new Blob(["file contents"]), "notes.txt");
  await api("admin/blog/assets", { method: "POST", body });
  const upload = requests.find(request => request.method === "POST");
  assert.equal(upload.body, body);
  assert.equal(upload.headers["Content-Type"], undefined);
  assert.equal(upload.headers["X-XSRF-TOKEN"], "upload-token");
  assert.equal(upload.headers["X-Requested-With"], "XMLHttpRequest");
  assert.equal(upload.credentials, "include");
});
