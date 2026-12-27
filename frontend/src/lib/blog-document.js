export const blogTypography = "[&_img]:my-4 [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-xl [&_table]:w-full [&_table]:min-w-96 [&_table]:border-collapse [&_td]:min-w-24 [&_td]:border [&_td]:border-slate-200 [&_td]:p-2 [&_td]:align-top [&_th]:min-w-24 [&_th]:border [&_th]:border-slate-200 [&_th]:bg-slate-50 [&_th]:p-2 [&_th]:text-left [&_th]:font-semibold [&_td_p]:my-0 [&_th_p]:my-0 dark:[&_td]:border-slate-700 dark:[&_th]:border-slate-700 dark:[&_th]:bg-slate-900 [&_.selectedCell]:bg-violet-100 dark:[&_.selectedCell]:bg-violet-950 [&_.tableWrapper]:overflow-x-auto text-base leading-7 wrap-anywhere text-slate-700 dark:text-slate-300 [&_p]:my-3 [&_h2]:mt-5 [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-slate-900 dark:[&_h2]:text-slate-100 [&_h3]:mt-4 [&_h3]:mb-2 [&_h3]:text-lg [&_h3]:font-semibold [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_li>p]:my-1 [&_blockquote]:my-4 [&_blockquote]:border-l-4 [&_blockquote]:border-violet-300 [&_blockquote]:pl-4 [&_blockquote]:text-slate-500 dark:[&_blockquote]:border-violet-700 dark:[&_blockquote]:text-slate-400 [&_pre]:my-4 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-slate-950 [&_pre]:p-3 [&_pre]:text-sm [&_pre]:text-slate-100 [&_code]:rounded [&_code]:bg-slate-100 [&_code]:px-1 [&_code]:font-mono [&_code]:text-sm dark:[&_code]:bg-slate-800 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_hr]:my-5 [&_hr]:border-slate-200 dark:[&_hr]:border-slate-700 [&_a]:text-violet-700 [&_a]:underline [&_a]:underline-offset-2 dark:[&_a]:text-violet-300";
export const textAlignment = { left: "text-left", center: "text-center", right: "text-right", justify: "text-justify" };
const paragraph = text => ({ type: "paragraph", content: text ? [{ type: "text", text }] : [] });
export function readBlogDocument(content = "", format = "plain") {
  if (format === "tiptap") {
    try { const document = JSON.parse(content); if (document?.type === "doc" && Array.isArray(document.content)) return document; } catch {}
  }
  const blocks = content.replace(/\r\n?/g, "\n").trim().split(/\n\s*\n/).filter(Boolean).flatMap(block => {
    const lines = block.split("\n");
    if (/^###? /.test(lines[0])) return [{ type: "heading", attrs: { level: lines[0].startsWith("### ") ? 3 : 2 }, content: [{ type: "text", text: lines[0].replace(/^#{2,3} /, "") }] }, ...(lines.length > 1 ? [paragraph(lines.slice(1).join("\n"))] : [])];
    if (lines.every(line => /^- /.test(line))) return [{ type: "bulletList", content: lines.map(line => ({ type: "listItem", content: [paragraph(line.slice(2))] })) }];
    if (lines.every(line => /^\d+\. /.test(line))) return [{ type: "orderedList", attrs: { start: 1 }, content: lines.map(line => ({ type: "listItem", content: [paragraph(line.replace(/^\d+\. /, ""))] })) }];
    return [paragraph(block)];
  });
  return { type: "doc", content: blocks.length ? blocks : [paragraph("")] };
}
export function blogText(content, format = "tiptap") {
  function text(node, depth = 0) {
    if (!node || depth > 20) return "";
    if (node.type === "text") return typeof node.text === "string" ? node.text : "";
    if (node.type === "hardBreak") return "\n";
    return (node.content || []).map(child => text(child, depth + 1)).join(["paragraph", "heading", "codeBlock"].includes(node.type) ? "" : "\n");
  }
  return text(readBlogDocument(content, format)).replace(/\s+/g, " ").trim();
}
export function safeBlogLink(value) {
  if (typeof value !== "string" || value.length > 2048 || /[\u0000-\u0020\u007f\\]/.test(value)) return null;
  if (/^\/(?!\/)/.test(value)) return value;
  if (/^mailto:[^<>?@]+@[^<>?@]+$/i.test(value)) return value;
  if (!/^https?:\/\//i.test(value)) return null;
  try { const url = new URL(value); return url.hostname && !url.username && !url.password ? url.href : null; } catch { return null; }
}
