import test from "node:test";
import assert from "node:assert/strict";
import { phoneUploadUrl } from "../src/lib/devices.js";

test("phone QR includes only the upload capability in its fragment", () => {
  const link = new URL(phoneUploadUrl("https://mafolder.example.com/old?management=secret", "session", "upload-only"));
  assert.equal(link.origin, "https://mafolder.example.com");
  assert.equal(link.pathname, "/phone-upload/session");
  assert.equal(link.search, "");
  assert.equal(link.hash, "#token=upload-only");
  assert.throws(() => phoneUploadUrl("javascript:alert(1)", "id", "token"));
  assert.throws(() => phoneUploadUrl("https://user:password@example.com", "id", "token"));
});
