import test from "node:test";
import assert from "node:assert/strict";
import { publisherConfig } from "../src/lib/advertising.js";

test("advertising ownership stays unconfigured without a real publisher identifier", () => {
  assert.equal(publisherConfig({}), null);
  for (const id of ["pub-placeholder", "1234567890123456", "pub-123", "pub-1234567890123456\nother-entry"])
    assert.throws(() => publisherConfig({ ADSENSE_PUBLISHER_ID: id }), /pub-/);
});

test("configured publisher produces the exact verification account and ads.txt entry", () => {
  assert.deepEqual(publisherConfig({ ADSENSE_PUBLISHER_ID: "pub-1234567890123456" }), {
    publisherId: "pub-1234567890123456",
    account: "ca-pub-1234567890123456",
    adsTxt: "google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n",
  });
});
