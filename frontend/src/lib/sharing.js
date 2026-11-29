export function transferShareUrl(origin, token) {
  const base = new URL(origin);
  if (
    !["http:", "https:"].includes(base.protocol) ||
    base.username ||
    base.password
  ) {
    throw new Error("A valid HTTP(S) origin is required.");
  }
  return new URL(`/t/${encodeURIComponent(token)}`, base.origin).href;
}

export function socialShareLinks(url) {
  const message = "Open this MaFolder transfer to preview and download files.";
  const targets = [
    ["WhatsApp", "https://wa.me/", { text: `${message} ${url}` }],
    ["Telegram", "https://t.me/share/url", { url, text: message }],
    ["Facebook", "https://www.facebook.com/sharer/sharer.php", { u: url }],
    ["X", "https://twitter.com/intent/tweet", { url, text: message }],
    ["LinkedIn", "https://www.linkedin.com/sharing/share-offsite/", { url }],
  ];
  return targets.map(([name, base, params]) => {
    const target = new URL(base);
    target.search = new URLSearchParams(params).toString();
    return { name, href: target.href };
  });
}
