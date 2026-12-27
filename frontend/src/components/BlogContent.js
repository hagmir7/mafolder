import { Fragment } from "react";
import { FileDown } from "lucide-react";
import { bytes } from "@/lib/api";
import { blogAssetURL } from "@/lib/blog-assets";
import { blogTypography, readBlogDocument, safeBlogLink, textAlignment } from "@/lib/blog-document";

function RichNode({ node, depth = 0, preview = false }) {
  if (!node || depth > 20) return null;
  if (node.type === "text") return (node.marks || []).slice(0, 7).reduce((children, mark, index) => {
    const tag = { bold: "strong", italic: "em", underline: "u", strike: "s", code: "code" }[mark.type];
    if (tag) { const Tag = tag; return <Tag key={index}>{children}</Tag>; }
    if (mark.type === "link") { const href = safeBlogLink(mark.attrs?.href); return href ? <a key={index} href={href} rel="noopener noreferrer">{children}</a> : children; }
    return children;
  }, node.text || "");
  const children = (node.content || []).map((child, index) => <RichNode key={index} node={child} depth={depth + 1} preview={preview} />);
  const align = textAlignment[node.attrs?.textAlign] || "";
  switch (node.type) {
    case "doc": return <Fragment>{children}</Fragment>;
    case "paragraph": return <p className={`${align} whitespace-pre-line`}>{children.length ? children : <br />}</p>;
    case "heading": { const Heading = node.attrs?.level === 3 ? "h3" : "h2"; return <Heading className={align}>{children}</Heading>; }
    case "bulletList": return <ul>{children}</ul>;
    case "orderedList": return <ol start={Number.isInteger(node.attrs?.start) ? node.attrs.start : 1}>{children}</ol>;
    case "listItem": return <li>{children}</li>;
    case "blockquote": return <blockquote>{children}</blockquote>;
    case "codeBlock": return <pre><code>{children}</code></pre>;
    case "table": return <div role="region" aria-label="Article table" tabIndex={0} className="my-4 max-w-full overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700"><table><tbody>{children}</tbody></table></div>;
    case "tableRow": return <tr>{children}</tr>;
    case "tableCell": return <td colSpan={Math.max(1, Math.min(20, Number(node.attrs?.colspan) || 1))} rowSpan={Math.max(1, Math.min(50, Number(node.attrs?.rowspan) || 1))}>{children}</td>;
    case "tableHeader": return <th scope="col" colSpan={Math.max(1, Math.min(20, Number(node.attrs?.colspan) || 1))} rowSpan={Math.max(1, Math.min(50, Number(node.attrs?.rowspan) || 1))}>{children}</th>;
    case "image": { const src = blogAssetURL(node.attrs?.assetId, preview); return src ? <img src={src} alt={node.attrs?.alt || ""} width={node.attrs?.width || undefined} height={node.attrs?.height || undefined} loading="lazy" decoding="async" data-blog-asset={node.attrs.assetId} /> : null; }
    case "attachment": { const href = blogAssetURL(node.attrs?.assetId, preview); return href ? <a href={href} className="my-3 flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 no-underline! hover:border-violet-300 dark:border-slate-700 dark:bg-slate-900" download><FileDown size={22} aria-hidden="true" className="shrink-0" /><span className="min-w-0"><strong className="block text-sm wrap-anywhere">{node.attrs?.name || "Download attachment"}</strong><span className="block text-xs text-slate-500 dark:text-slate-400">Download file &middot; {bytes(Number(node.attrs?.size) || 0)}</span></span></a> : null; }
    case "hardBreak": return <br />;
    case "horizontalRule": return <hr />;
    default: return null;
  }
}
export default function BlogContent({ content = "", format = "plain", preview = false }) {
  return <div className={blogTypography}><RichNode node={readBlogDocument(content, format)} preview={preview} /></div>;
}
