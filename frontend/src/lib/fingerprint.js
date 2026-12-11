// Bounded content identity check for refresh recovery; no file bytes persist in localStorage.
export async function fingerprint(file) {
  const sample = new Blob([
    file.slice(0, 65536),
    file.slice(Math.max(0, file.size - 65536)),
    String(file.size),
    file.webkitRelativePath || file.relativePath || file.name,
    String(file.lastModified),
  ]);
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", await sample.arrayBuffer()),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}
