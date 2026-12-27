import test from "node:test";
import assert from "node:assert/strict";
import { blogAssetURL } from "../src/lib/blog-assets.js";
import { readBlogDocument, blogText, safeBlogLink } from "../src/lib/blog-document.js";

test("legacy paragraphs, headings and lists become editable rich text without losing content", () => {
  const document = readBlogDocument("## Share your files\n\nKeep the originals.\n\n- Choose a folder\n- Copy the link");
  assert.equal(document.content[0].type, "heading");
  assert.equal(document.content[2].type, "bulletList");
  assert.equal(blogText(JSON.stringify(document)), "Share your files Keep the originals. Choose a folder Copy the link");
  assert.equal(readBlogDocument("<script>alert(1)</script>").content[0].content[0].text, "<script>alert(1)</script>");
});
test("rich text counts visible characters instead of JSON formatting and keeps marks", () => {
  const content = JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Strong words", marks: [{ type: "bold" }] }] }] });
  assert.equal(blogText(content), "Strong words");
  assert.equal(readBlogDocument(content, "tiptap").content[0].content[0].marks[0].type, "bold");
  assert.equal(blogText(JSON.stringify({ type: "doc", content: [{ type: "paragraph" }] })), "");
});
test("article links allow web, email and site paths while refusing executable or disguised URLs", () => {
  for (const url of ["https://mafolder.com/blog", "http://example.com", "mailto:contact@mafolder.com", "/how-it-works"]) assert.ok(safeBlogLink(url), url);
  for (const url of ["javascript:alert(1)", "data:text/html,test", "//evil.test", "/\\evil.test", "https://user:password@example.com", "java\nscript:alert(1)", "ftp://example.com", ""]) assert.equal(safeBlogLink(url), null, url);
});


test("attachments use only validated IDs and separate private preview URLs from public downloads", () => {
  const id = "c9d2c994-e0f6-442b-93d1-a005180f6f27";
  assert.match(blogAssetURL(id), /\/api\/v1\/blog\/assets\//);
  assert.match(blogAssetURL(id, true), /\/api\/v1\/admin\/blog\/assets\//);
  for (const id of ["../storage/secrets", "https://example.com/picture.png", "bad-id", "x?script=1"]) assert.equal(blogAssetURL(id), null);
  const document = { type: "doc", content: [{ type: "image", attrs: { assetId: id, alt: "Not body text" } }, { type: "attachment", attrs: { assetId: id, name: "Not body text" } }, { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "A table value" }] }] }] }] }] };
  assert.equal(blogText(JSON.stringify(document)), "A table value");
});
