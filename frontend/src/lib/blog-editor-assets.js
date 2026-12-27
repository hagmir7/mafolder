import { Node, mergeAttributes } from "@tiptap/core";
import Image from "@tiptap/extension-image";
import { blogAssetURL, validBlogAsset } from "./blog-assets.js";
import { bytes } from "./api.js";

export const BlogImage = Image.extend({
  addAttributes() {
    return { ...this.parent?.(), assetId: { default: null, parseHTML: element => element.getAttribute("data-blog-asset"), renderHTML: attrs => ({ "data-blog-asset": attrs.assetId }) }, width: { default: null }, height: { default: null }, name: { default: "" }, size: { default: 0 } };
  },
  parseHTML() { return [{ tag: "img[data-blog-asset]", getAttrs: element => validBlogAsset(element.getAttribute("data-blog-asset")) ? null : false }]; },
  renderHTML({ HTMLAttributes }) {
    return ["img", mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, { src: blogAssetURL(HTMLAttributes["data-blog-asset"], true) || "", class: "my-4 h-auto max-w-full rounded-xl" })];
  },
});
export const BlogAttachment = Node.create({
  name: "attachment", group: "block", atom: true, draggable: true,
  addAttributes() {
    return { assetId: { default: null, parseHTML: element => element.getAttribute("data-blog-asset"), renderHTML: attrs => ({ "data-blog-asset": attrs.assetId }) }, name: { default: "Attachment" }, size: { default: 0 } };
  },
  parseHTML() { return [{ tag: "div[data-blog-attachment]", getAttrs: element => validBlogAsset(element.getAttribute("data-blog-asset")) ? null : false }]; },
  renderHTML({ node, HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-blog-attachment": "", class: "my-3 flex min-w-0 items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900" }), ["span", { class: "rounded bg-violet-100 px-2 py-1 text-xs font-semibold text-violet-700 dark:bg-violet-950 dark:text-violet-300" }, "FILE"], ["span", { class: "min-w-0 text-sm wrap-anywhere" }, node.attrs.name || "Attachment", ["small", { class: "block text-xs text-slate-500" }, bytes(Number(node.attrs.size) || 0)]]];
  },
});
