export const defaultPublisherId = "pub-1482806624309021";
// Rotating ad delivery origins are allowed only inside the sandboxed banner document.
export const bannerContentSecurityPolicy = "default-src 'none'; script-src 'unsafe-inline' https:; style-src 'unsafe-inline' https:; img-src data: https:; connect-src https:; frame-src https:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";
export const googleAdOrigins = [
  "https://*.googlesyndication.com",
  "https://*.doubleclick.net",
  "https://*.googleadservices.com",
  "https://*.googletagservices.com",
  "https://*.google.com",
  "https://*.gstatic.com",
  "https://*.googleapis.com",
  "https://*.adtrafficquality.google",
];

export function publisherConfig(env = process.env) {
  if (env.ADSENSE_ENABLED === "false") return null;
  const id = env.ADSENSE_PUBLISHER_ID?.trim() || defaultPublisherId;
  if (!/^pub-\d{16}$/.test(id)) throw new Error("ADSENSE_PUBLISHER_ID must be your pub- identifier followed by 16 digits.");
  return { publisherId: id, account: `ca-${id}`, adsTxt: `google.com, ${id}, DIRECT, f08c47fec0942fa0\n` };
}
