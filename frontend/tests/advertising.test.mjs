import test from "node:test";
import assert from "node:assert/strict";
import { publisherConfig, defaultPublisherId } from "../src/lib/advertising.js";

test("advertising can be disabled and malformed publisher identifiers are rejected", () => {
  assert.equal(publisherConfig({ ADSENSE_ENABLED: "false" }), null);
  for (const id of ["pub-placeholder", "1234567890123456", "pub-123", "pub-1234567890123456\nother-entry"])
    assert.throws(() => publisherConfig({ ADSENSE_PUBLISHER_ID: id }), /pub-/);
});

test("the supplied MaFolder publisher is used when no override is configured", () => {
  assert.equal(defaultPublisherId, "pub-1482806624309021");
  assert.equal(publisherConfig({}).account, "ca-pub-1482806624309021");
  assert.equal(publisherConfig({ ADSENSE_PUBLISHER_ID: "" }).adsTxt, "google.com, pub-1482806624309021, DIRECT, f08c47fec0942fa0\n");
});

test("configured publisher produces the exact verification account and ads.txt entry", () => {
  assert.deepEqual(publisherConfig({ ADSENSE_PUBLISHER_ID: "pub-1234567890123456" }), {
    publisherId: "pub-1234567890123456",
    account: "ca-pub-1234567890123456",
    adsTxt: "google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n",
  });
});
