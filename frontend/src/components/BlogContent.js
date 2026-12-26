import { Fragment } from "react";
import { blogTypography, readBlogDocument, safeBlogLink, textAlignment } from "@/lib/blog-document";

function RichNode({ node, depth = 0 }) {
  if (!node || depth > 20) return null;
  if (node.type === "text") return (node.marks || []).slice(0, 7).reduce((children, mark, index) => {
    const tag = { bold: "strong", italic: "em", underline: "u", strike: "s", code: "code" }[mark.type];
    if (tag) { const Tag = tag; return <Tag key={index}>{children}</Tag>; }
    if (mark.type === "link") { const href = safeBlogLink(mark.attrs?.href); return href ? <a key={index} href={href} rel="noopener noreferrer">{children}</a> : children; }
    return children;
  }, node.text || "");
  const children = (node.content || []).map((child, index) => <RichNode key={index} node={child} depth={depth + 1} />);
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
    case "hardBreak": return <br />;
    case "horizontalRule": return <hr />;
    default: return null;
  }
}
export default function BlogContent({ content = "", format = "plain" }) {
  return <div className={blogTypography}><RichNode node={readBlogDocument(content, format)} /></div>;
}
