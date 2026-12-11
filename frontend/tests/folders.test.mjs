import test from "node:test";
import assert from "node:assert/strict";
import { droppedFolderFiles, relativePath, folderHandleFiles } from "../src/lib/folders.js";
import { fingerprint } from "../src/lib/fingerprint.js";

const fileEntry = (name) => ({ name, isFile: true, file(resolve) { resolve(new File(["contents"], name, { lastModified: 1 })); } });
function directory(name, batches) {
  return { name, isDirectory: true, createReader() { let i = 0; return { readEntries(resolve) { resolve(batches[i++] || []); } }; } };
}
function transfer(entry) { return { items: [{ webkitGetAsEntry: () => entry }] }; }

test("folder drops drain every batch and retain nested relative paths", async () => {
  const entry = directory("Project", [[fileEntry("one.txt")], [directory("docs", [[fileEntry("two.txt")]])]]);
  const files = await droppedFolderFiles(transfer(entry), 20);
  assert.deepEqual(files.map(relativePath), ["Project/one.txt", "Project/docs/two.txt"]);
});
test("folder drops stop at the file limit instead of silently omitting files", async () => {
  await assert.rejects(droppedFolderFiles(transfer(directory("Project", [[fileEntry("one.txt"), fileEntry("two.txt")]])), 1), /at most 1 files/);
});
test("folder drops report read failures and ignore empty directories", async () => {
  assert.deepEqual(await droppedFolderFiles(transfer(directory("empty", [])), 20), []);
  await assert.rejects(droppedFolderFiles(transfer({ isFile: true, name: "bad.txt", file(resolve, reject) { reject(new Error("Access denied")); } }), 20), /Access denied/);
});
test("resume fingerprints distinguish identical files in different subfolders", async () => {
  const file = new File(["same"], "report.txt", { lastModified: 1 });
  const other = new File(["same"], "report.txt", { lastModified: 1 });
  Object.defineProperty(file, "relativePath", { value: "Project/a/report.txt" });
  Object.defineProperty(other, "relativePath", { value: "Project/b/report.txt" });
  assert.notEqual(await fingerprint(file), await fingerprint(other));
});

function handleDirectory(name, children) { return { name, kind: "directory", async *values() { yield* children; } }; }
function handleFile(name) { return { name, kind: "file", async getFile() { return new File(["contents"], name); } }; }
test("modern directory handles preserve the root and nested folder paths", async () => {
  const root = handleDirectory("Project", [handleFile("one.txt"), handleDirectory("docs", [handleFile("two.txt")])]);
  assert.deepEqual((await folderHandleFiles(root, 20)).map(relativePath), ["Project/one.txt", "Project/docs/two.txt"]);
});
test("modern directory handles respect limits and surface read errors", async () => {
  const root = handleDirectory("Project", [handleFile("one.txt"), handleFile("two.txt")]);
  await assert.rejects(folderHandleFiles(root, 1), /at most 1 files/);
  await assert.rejects(folderHandleFiles({ name: "bad.txt", kind: "file", async getFile() { throw new Error("Read denied"); } }, 20), /Read denied/);
});
