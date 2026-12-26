export default function BlogContent({ content = "" }) {
  const blocks = content.replace(/\r\n?/g, "\n").trim().split(/\n\s*\n/).filter(Boolean);
  return <div className="space-y-4 text-base leading-7 wrap-anywhere text-slate-700 dark:text-slate-300">{blocks.map((block, index) => {
    const lines = block.split("\n");
    if (/^###? /.test(lines[0])) {
      const Heading = lines[0].startsWith("### ") ? "h3" : "h2";
      return <div key={index} className="space-y-2"><Heading className="pt-2 text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">{lines[0].replace(/^#{2,3} /, "")}</Heading>{lines.length > 1 && <p className="whitespace-pre-line">{lines.slice(1).join("\n")}</p>}</div>;
    }
    if (lines.every(line => /^- /.test(line))) return <ul key={index} className="list-disc space-y-1 pl-5">{lines.map((line, item) => <li key={item}>{line.slice(2)}</li>)}</ul>;
    if (lines.every(line => /^\d+\. /.test(line))) return <ol key={index} className="list-decimal space-y-1 pl-5">{lines.map((line, item) => <li key={item}>{line.replace(/^\d+\. /, "")}</li>)}</ol>;
    return <p key={index} className="whitespace-pre-line">{block}</p>;
  })}</div>;
}
