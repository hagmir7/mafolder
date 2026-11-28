export function publisherConfig(env = process.env) {
  const id = env.ADSENSE_PUBLISHER_ID?.trim() || "";
  if (!id) return null;
  if (!/^pub-\d{16}$/.test(id)) throw new Error("ADSENSE_PUBLISHER_ID must be your pub- identifier followed by 16 digits.");
  return { publisherId: id, account: `ca-${id}`, adsTxt: `google.com, ${id}, DIRECT, f08c47fec0942fa0\n` };
}
