export function phoneUploadUrl(origin, session, token) {
  const base = new URL(origin);
  if (!["http:", "https:"].includes(base.protocol) || base.username || base.password) throw new Error("A valid site origin is required.");
  const url = new URL(`/phone-upload/${encodeURIComponent(session)}`, base.origin);
  url.hash = new URLSearchParams({ token }).toString();
  return url.href;
}
