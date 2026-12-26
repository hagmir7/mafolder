import Link from "next/link";
import { Code2, KeyRound, Download, ArrowRight } from "lucide-react";
import StructuredData from "@/components/StructuredData";
import { publicMetadata, site } from "@/lib/seo";

const description = "Build file and folder sharing into your application with the MaFolder API. Create API keys, upload files, generate private links, and track a 10 GB allowance per key.";
export const metadata = publicMetadata({ title: "File Sharing API & Developer Documentation", description, path: "/developers" });
const apiBase = `${(process.env.NEXT_PUBLIC_API_URL || "https://api.mafolder.com").replace(/\/$/, "")}/api/developer/v1`;
const endpoints = [
  ["GET", "/usage", "This key's lifetime usage and remaining bytes"],
  ["GET", "/capabilities", "Current file, transfer, chunk, and archive limits"],
  ["GET", "/transfers", "Paginated transfers created with this key"],
  ["POST", "/transfers", "Create a transfer and reserve its declared bytes"],
  ["GET / PATCH / DELETE", "/transfers/{id}", "Inspect, update, or delete this key's transfer"],
  ["POST", "/transfers/{id}/files/{file}/init", "Start a single or multipart upload"],
  ["POST", "/transfers/{id}/files/{file}/sign", "Get a signed URL for a numbered part"],
  ["POST", "/transfers/{id}/files/{file}/parts", "List already uploaded parts"],
  ["POST", "/transfers/{id}/files/{file}/complete", "Verify and seal a file after uploading"],
  ["POST", "/transfers/{id}/files/{file}/abort", "Abort upload and fail the transfer"],
  ["POST", "/transfers/{id}/finalize", "Finalize after every file completes"],
  ["GET", "/transfers/{id}/activity", "Read paginated download authorizations"],
];
function Example({ children }) { return <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-950 p-3 text-xs leading-relaxed text-slate-100"><code>{children}</code></pre>; }
export default function DevelopersPage() {
  const url = `${site.url}/developers`;
  return <div className="mx-auto max-w-5xl space-y-4">
    <StructuredData data={{ "@context": "https://schema.org", "@type": "WebPage", url, name: "MaFolder Developer API", description }} />
    <header className="rounded-xl border border-violet-100 bg-white p-4 dark:border-violet-950 dark:bg-slate-900"><p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-violet-600 dark:text-violet-400"><Code2 size={18} aria-hidden="true" />Build with MaFolder</p><h1 className="text-2xl font-bold tracking-tight sm:text-3xl">File sharing API for developers</h1><p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-500 dark:text-slate-400">Upload files and folders, create private share links, and control access from your server. Every API key includes a 10 GB lifetime upload allowance.</p><div className="mt-4 flex flex-wrap gap-2"><Link href="/api-keys" className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white"><KeyRound size={16} aria-hidden="true" />Manage API keys</Link><a href="/developer-openapi.json" download className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium dark:border-slate-700"><Download size={16} aria-hidden="true" />Download OpenAPI</a></div></header>
    <nav aria-label="Developer guide" className="flex flex-wrap gap-x-4 gap-y-2 text-xs font-medium text-violet-600 dark:text-violet-400">{[["authentication", "Authentication"], ["quota", "Usage allowance"], ["quickstart", "Quick start"], ["multipart", "Large files"], ["endpoints", "Endpoints"], ["errors", "Errors"]].map(([id, label]) => <a key={id} href={`#${id}`} className="hover:underline">{label}</a>)}</nav>
    <section id="authentication" className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><h2 className="text-lg font-semibold">1. Create and protect your API key</h2><p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">Sign in, verify your email, and create a named key on the API keys page. The secret is shown once. Store it in a server environment variable and send it in the Authorization header. Developer requests use no session cookie or CSRF handshake. Each key can access only transfers created with that key, including when multiple keys belong to one account.</p><Example>{`Base URL: ${apiBase}
Authorization: Bearer mf_live_YOUR_SECRET_KEY
Accept: application/json`}</Example><p className="mt-3 text-sm leading-relaxed text-slate-500 dark:text-slate-400">Never put keys in browser JavaScript, mobile app bundles, source control, query strings, or share links. Do not forward Authorization to signed upload URLs. You can keep up to five active keys. Revoke a key if it is exposed; already-issued signed storage URLs may remain usable until their short expiry.</p></section>
    <section id="quota" className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><h2 className="text-lg font-semibold">2. Understand the 10 GB allowance</h2><p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">Each key includes exactly 10,000,000,000 upload bytes for its lifetime. Creating a transfer counts the sum of its declared file sizes, before uploading. Failed validation does not count; abandoned, failed, expired, or deleted transfers are not refunded. There is no monthly reset. Download traffic and read requests do not consume this upload allowance. Existing account storage limits apply in addition to the key allowance.</p><Example>{String.raw`curl "${apiBase}/usage" \
  -H "Authorization: Bearer $MAFOLDER_API_KEY"

# Response data: limit_bytes, used_bytes, remaining_bytes
# Response headers: X-API-Quota-Limit, X-API-Quota-Used, X-API-Quota-Remaining`}</Example><p className="mt-3 text-sm leading-relaxed text-slate-500 dark:text-slate-400">An exhausted key can still inspect, finish, and delete existing transfers. Read <code className="break-all">{apiBase}/capabilities</code> for your current file size and transfer limits. These limits use bytes; the website may display them in GiB.</p></section>
    <section id="quickstart" className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><h2 className="text-lg font-semibold">3. Upload your first file</h2><p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">The sequence is create, initialize, PUT the bytes, complete each file, then finalize the transfer. The following example uses curl and jq for a small file below multipart_threshold. Set FILE to your file path and SIZE to its exact byte size.</p><Example>{String.raw`API="${apiBase}"
FILE="hello.txt"
SIZE=12
REQUEST_ID="$(uuidgen)"

CREATE=$(curl --fail-with-body "$API/transfers" \
  -H "Authorization: Bearer $MAFOLDER_API_KEY" \
  -H "Idempotency-Key: $REQUEST_ID" \
  -H "Content-Type: application/json" \
  --data "{\"files\":[{\"name\":\"hello.txt\",\"size\":$SIZE}]}")

TRANSFER=$(printf '%s' "$CREATE" | jq -r '.data.id')
FILE_ID=$(printf '%s' "$CREATE" | jq -r '.data.files[0].id')
SHARE_URL=$(printf '%s' "$CREATE" | jq -r '.data.share_url')

INIT=$(curl --fail-with-body -X POST "$API/transfers/$TRANSFER/files/$FILE_ID/init" \
  -H "Authorization: Bearer $MAFOLDER_API_KEY")
UPLOAD_URL=$(printf '%s' "$INIT" | jq -r '.url')

# Send any headers returned in INIT.headers, without the API key.
curl --fail-with-body -X PUT "$UPLOAD_URL" --data-binary "@$FILE"

curl --fail-with-body -X POST "$API/transfers/$TRANSFER/files/$FILE_ID/complete" \
  -H "Authorization: Bearer $MAFOLDER_API_KEY"
curl --fail-with-body -X POST "$API/transfers/$TRANSFER/finalize" \
  -H "Authorization: Bearer $MAFOLDER_API_KEY"

printf '%s\n' "$SHARE_URL"`}</Example><p className="mt-3 text-sm leading-relaxed text-slate-500 dark:text-slate-400">Use a unique Idempotency-Key for each new transfer. Retry creation with the same key and payload to receive the original transfer without another allowance charge. Matching retries return 200; the first creation returns 201; reusing it with a different payload returns 409. Poll <code className="break-all">GET {apiBase}/transfers/{"{id}"}</code> until state is ready before telling recipients the files are downloadable.</p><a href="/examples/upload.mjs" download className="mt-3 inline-flex min-h-9 items-center gap-2 text-sm font-medium text-violet-600 hover:underline dark:text-violet-400"><Download size={16} aria-hidden="true" />Download a complete Node.js example</a><Example>{`# Node.js 18+, using your server environment
export MAFOLDER_API_KEY="your API key"
node upload.mjs /path/to/file`}</Example></section>
    <section id="multipart" className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><h2 className="text-lg font-semibold">Large files, folders, and resumable uploads</h2><ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-slate-500 dark:text-slate-400"><li>Read <code className="break-all">{apiBase}/capabilities</code>. If a file is at least multipart_threshold bytes, init returns an uploadId and key instead of a single PUT URL.</li><li>Split the file into chunk_bytes parts. Use 1-based partNumber values when calling sign. Upload each chunk to its returned URL, with the returned headers. Only the last part may be smaller.</li><li>Call parts to reconcile accepted parts after interruption. Sign fresh URLs for missing parts; URLs expire quickly. Re-uploading a part does not create a new transfer or consume the allowance again.</li><li>Call complete for each file, then finalize. Keep polling until ready, or handle failed, expired, revoked, and deleted states.</li></ol><p className="mt-3 text-sm leading-relaxed text-slate-500 dark:text-slate-400">For folders, include a safe relative_path for each file, such as Project/docs/report.pdf, and set name to report.pdf. ZIP downloads preserve these paths. Absolute paths, parent traversal, backslashes, and paths that do not match the filename are rejected. Empty directories are not uploaded. Passwords, expiration, download limits, and archive availability follow the same rules as browser transfers.</p></section>
    <section id="endpoints"><h2 className="mb-3 text-lg font-semibold">Endpoint reference</h2><p className="mb-3 text-sm leading-relaxed text-slate-500 dark:text-slate-400">These are API URL templates. Replace <code>{"{id}"}</code> and <code>{"{file}"}</code> with the transfer and file IDs returned by the API. Send requests to the API base URL shown here; these templates are documentation, not website navigation links.</p><div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"><table className="w-full text-left text-xs"><thead className="bg-slate-50 dark:bg-slate-800"><tr><th className="p-3">Method</th><th className="p-3">API URL template</th><th className="p-3">Purpose</th></tr></thead><tbody className="divide-y divide-slate-200 dark:divide-slate-800">{endpoints.map(([method, path, purpose]) => <tr key={method + path}><td className="whitespace-nowrap p-3 font-semibold">{method}</td><td className="p-3 font-mono"><code>{apiBase}{path}</code></td><td className="min-w-44 p-3 text-slate-500 dark:text-slate-400">{purpose}</td></tr>)}</tbody></table></div><p className="mt-2 text-xs text-slate-500">The OpenAPI download contains payload fields, validation limits, and response schemas. Key creation and revocation happen in your signed-in dashboard.</p></section>
    <section id="errors" className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><h2 className="text-lg font-semibold">Errors and rate limits</h2><dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">{[["401", "Missing, invalid, or revoked key."], ["403", "Suspended or unverified account, key scope denied, or upload allowance exhausted."], ["409", "Transfer state conflict, or the same Idempotency-Key with a changed payload."], ["422", "Invalid fields, incomplete upload parts, transfer size limit, or account storage quota exceeded."], ["429", "Rate limit exceeded. Respect Retry-After and retry with backoff."], ["5xx", "Temporary server or storage error. Retry transfer creation only with its original idempotency key."]].map(([status, meaning]) => <div key={status}><dt className="font-semibold">{status}</dt><dd className="mt-1 text-slate-500 dark:text-slate-400">{meaning}</dd></div>)}</dl><p className="mt-3 text-sm leading-relaxed text-slate-500 dark:text-slate-400">The API allows 120 requests per minute per key. Transfer creation is also limited to 10 per minute per account, and upload metadata actions to 300 per minute per account. Keep polling infrequent and upload chunks with bounded concurrency.</p></section>
    <Link href="/api-keys" className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-violet-600 hover:underline dark:text-violet-400">Create your first API key<ArrowRight size={16} aria-hidden="true" /></Link>
  </div>;
}
