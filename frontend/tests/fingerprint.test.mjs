import test from "node:test";
import assert from "node:assert/strict";
import { fingerprint } from "../src/lib/fingerprint.js";
import { bytes } from "../src/lib/api.js";
test("reselection identity distinguishes contents, names and modification times", async () => {
  const original = new File(["expected bytes"], "example.txt", {
    lastModified: 100,
  });
  assert.equal(
    await fingerprint(original),
    await fingerprint(
      new File(["expected bytes"], "example.txt", { lastModified: 100 }),
    ),
  );
  for (const changed of [
    new File(["different data"], "example.txt", { lastModified: 100 }),
    new File(["expected bytes"], "other.txt", { lastModified: 100 }),
    new File(["expected bytes"], "example.txt", { lastModified: 101 }),
  ])
    assert.notEqual(await fingerprint(original), await fingerprint(changed));
});
test("binary units are explicit and consistent", () => {
  assert.equal(bytes(0), "0 B");
  assert.equal(bytes(1024), "1.0 KiB");
  assert.equal(bytes(2 * 1024 ** 3), "2.00 GiB");
});
