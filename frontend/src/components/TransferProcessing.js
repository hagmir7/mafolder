import { FileText, Lock, ShieldCheck } from "lucide-react";
import { bytes } from "@/lib/api";

const statuses = {
  pending: "Waiting for upload",
  uploading: "Uploading",
  uploaded: "Waiting for security check",
  scanning: "Checking file",
  scan_pending: "Waiting for security service",
  ready: "Security check passed",
  rejected: "Blocked",
};

export default function TransferProcessing({ state, transfer, delayed = false }) {
  const files = transfer?.files || [];
  const checked = files.filter((file) => file.state === "ready").length;
  const waiting = files.some((file) => file.state === "scan_pending");
  return (
    <section className="mx-auto max-w-4xl space-y-3" aria-labelledby="transfer-processing-title">
      <header className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-2 flex items-center gap-2 text-sm font-medium text-violet-700 dark:text-violet-300"><ShieldCheck size={20} />{state === "uploading" ? "Upload in progress" : "Security checks in progress"}</div>
        <h1 id="transfer-processing-title" className="text-2xl font-bold tracking-tight">{transfer?.title || "Preparing your files"}</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">You can see the files below. Downloads and previews open after all files pass their security checks. This page updates automatically.</p>
        {state === "processing" && files.length > 0 && <div className="mt-3"><p role="status" className="mb-1.5 text-sm">{checked} of {files.length} files checked</p><progress aria-label="Files checked" className="h-2 w-full accent-violet-600" max={files.length} value={checked} /></div>}
        {(delayed || waiting) && <p role="status" className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">{waiting ? "The security service is temporarily unavailable. Checks will retry automatically." : "Security checks are taking longer than usual."} Please return later or contact the sender if this continues.</p>}
      </header>
      {files.length > 0 && <ul aria-label="Files being prepared" className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white px-4 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
        {files.map((file) => <li key={file.id} className="flex flex-wrap items-center gap-3 py-3">
          <FileText aria-hidden="true" size={22} className="shrink-0 text-violet-600 dark:text-violet-400" />
          <div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold">{file.name}</p><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{bytes(file.size)} · {statuses[file.state] || "Preparing file"}</p></div>
          <button type="button" disabled aria-label={`Download ${file.name} after security checks`} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-500 disabled:cursor-not-allowed dark:border-slate-700 dark:text-slate-400"><Lock size={14} />Download</button>
        </li>)}
      </ul>}
      <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">If a file is flagged as harmful, the transfer is blocked and its stored files are queued for deletion.</p>
    </section>
  );
}
