// Node.js 18+; keep MAFOLDER_API_KEY in your server environment.
import { stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { basename } from "node:path";
import { randomUUID } from "node:crypto";

const base = (process.env.MAFOLDER_API_BASE || "https://api.mafolder.com/api/developer/v1").replace(/\/$/, "");
const key = process.env.MAFOLDER_API_KEY;
const filename = process.argv[2];
async function api(path, method = "GET", body, headers = {}) {
  const response = await fetch(`${base}/${path}`, { method,
    headers: { Authorization: `Bearer ${key}`, Accept: "application/json", ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) throw new Error(`API ${response.status}: ${data?.message || "Request failed"}`);
  return data;
}
async function put(url, headers, start, end) {
  // Never forward the API key to a signed storage URL.
  const response = await fetch(url, { method: "PUT", headers: { ...headers, "Content-Length": String(end - start + 1) }, body: createReadStream(filename, { start, end }), duplex: "half" });
  if (!response.ok) throw new Error(`Storage upload failed (${response.status})`);
}
async function main() {
  if (!key || !filename) throw new Error("Set MAFOLDER_API_KEY and run: node upload.mjs /path/to/file");
  const file = await stat(filename);
  if (!file.isFile() || file.size < 1) throw new Error("Choose a non-empty file.");
  const caps = await api("capabilities");
  if (file.size > caps.max_file_bytes || file.size > caps.max_bytes) throw new Error("This file exceeds your transfer limits.");
  const idempotency = randomUUID();
  const payload = { files: [{ name: basename(filename), size: file.size }] };
  const created = await api("transfers", "POST", payload, { "Idempotency-Key": idempotency });
  const transfer = created.data;
  const endpoint = `transfers/${transfer.id}/files/${transfer.files[0].id}`;
  const upload = await api(`${endpoint}/init`, "POST", {});
  if (!upload.complete) {
    if (upload.url) await put(upload.url, upload.headers, 0, file.size - 1);
    else {
      for (let part = 1, start = 0; start < file.size; part++, start += caps.chunk_bytes) {
        const signed = await api(`${endpoint}/sign`, "POST", { partNumber: part });
        await put(signed.url, signed.headers, start, Math.min(start + caps.chunk_bytes, file.size) - 1);
      }
    }
    await api(`${endpoint}/complete`, "POST", {});
  }
  await api(`transfers/${transfer.id}/finalize`, "POST", {});
  let result;
  for (let attempt = 0; attempt < 30; attempt++) {
    result = await api(`transfers/${transfer.id}`);
    if (result.data.state !== "processing") break;
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
  console.log(`Transfer state: ${result.data.state}`);
  console.log(`Share link: ${transfer.share_url}`);
  console.log("Recipients can download once the transfer state is ready.");
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
