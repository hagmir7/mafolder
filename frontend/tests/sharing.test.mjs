import test from "node:test";
import assert from "node:assert/strict";
import { socialShareLinks, transferShareUrl } from "../src/lib/sharing.js";

test("sharing uses only the transfer path, never page queries, fragments or credentials", () => {
  assert.equal(
    transferShareUrl(
      "https://parcel.example.com/t/old?password=secret#management-key",
      "public-token",
    ),
    "https://parcel.example.com/t/public-token",
  );
  assert.equal(
    transferShareUrl(
      "https://parcel.example.com",
      "token?private=value#fragment",
    ),
    "https://parcel.example.com/t/token%3Fprivate%3Dvalue%23fragment",
  );
  assert.throws(() => transferShareUrl("javascript:alert(1)", "token"), /HTTP/);
  assert.throws(
    () => transferShareUrl("https://user:password@parcel.example.com", "token"),
    /HTTP/,
  );
});

test("social intents encode the exact public transfer link", () => {
  const link = "https://parcel.example.com/t/public-token";
  const links = socialShareLinks(link);
  assert.deepEqual(
    links.map((target) => target.name),
    ["WhatsApp", "Telegram", "Facebook", "X", "LinkedIn"],
  );
  for (const target of links) {
    const url = new URL(target.href);
    assert.equal(url.protocol, "https:");
    if (target.name === "WhatsApp")
      assert.ok(url.searchParams.get("text").endsWith(link));
    else
      assert.equal(
        url.searchParams.get(target.name === "Facebook" ? "u" : "url"),
        link,
      );
  }
});
