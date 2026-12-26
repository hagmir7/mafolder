"use client";

import { use, useState, useRef, useEffect, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  FileText,
  Download,
  Lock,
  Eye,
  Archive,
  Flag,
  X,
} from "lucide-react";
import { api, bytes } from "@/lib/api";
import Link from "next/link";
import ActionButton from "@/components/ActionButton";
import TransferReportForm from "@/components/TransferReportForm";
import TransferShare from "@/components/TransferShare";
import TransferProcessing from "@/components/TransferProcessing";
export default function Page({ params }) {
  const { token } = use(params);
  const [password, setPassword] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(""),
    [preview, setPreview] = useState(null),
    [report, setReport] = useState(false),
    [reportedFile, setReportedFile] = useState(null),
    [reportRequest, setReportRequest] = useState(0),
    [zipRequested, setZipRequested] = useState(false);
  function openReport(file = null) {
    setReportedFile(file);
    setReport(true);
    setReportRequest(request => request + 1);
  }
  const keys = useRef({});
  const downloadZipWhenReady = useRef(false);
  useEffect(() => {
    downloadZipWhenReady.current = false;
    setZipRequested(false);
  }, [token]);
  const qc = useQueryClient();
  const transfer = useQuery({
    queryKey: ["public", token],
    queryFn: () => api(`public/${token}`),
    retry: false,
    refetchInterval: (q) =>
      [410, 423].includes(q.state.error?.status) ? false : ["processing", "uploading"].includes(q.state.data?.state) ? 4000 : false,
  });
  const archive = useQuery({
    queryKey: ["archive", token],
    queryFn: () => api(`public/${token}/archive`),
    enabled: transfer.data?.data?.state === "ready",
    retry: false,
    refetchIntervalInBackground: true,
    refetchInterval: (q) =>
      [410, 423].includes(q.state.error?.status) ? false : ["queued", "generating"].includes(q.state.data?.state) ? 3000 : false,
  });
  async function unlock(e) {
    e.preventDefault();
    setError("");
    try {
      await api(`public/${token}/unlock`, {
        method: "POST",
        body: {
          password,
        },
      });
      setPassword("");
      qc.invalidateQueries({
        queryKey: ["public", token],
      });
    } catch (e) {
      setError(e.message);
    }
  }
  const download = useCallback(async (target) => {
    setError("");
    setBusy(target);
    try {
      const key =
        keys.current[target] || (keys.current[target] = crypto.randomUUID());
      const r = await api(`public/${token}/downloads/${target}`, {
        method: "POST",
        body: {
          idempotency_key: key,
        },
      });
      delete keys.current[target];
      const a = document.createElement("a");
      a.href = r.url;
      a.rel = "noopener noreferrer";
      a.click();
      setNotice(
        "Download authorized. Your browser will receive the file directly from storage.",
      );
      qc.invalidateQueries({
        queryKey: ["public", token],
      });
    } catch (e) {
      setError(e.message);
      if (e.status && e.status !== 500) delete keys.current[target];
    } finally {
      setBusy("");
    }
  }, [token, qc]);
  useEffect(() => {
    if (archive.data?.state === "ready" && downloadZipWhenReady.current) {
      downloadZipWhenReady.current = false;
      void download("archive");
    }
    if (archive.data?.state === "failed" || archive.error) downloadZipWhenReady.current = false;
  }, [archive.data?.state, archive.error, download]);
  async function showPreview(f) {
    setError("");
    try {
      const p = await api(`public/${token}/previews/${f.id}`, {
        method: "POST",
      });
      if (p.isolated) {
        window.open(p.url, "_blank", "noopener,noreferrer");
      } else setPreview(p.url);
    } catch (e) {
      setError(e.message);
    }
  }
  async function zip() {
    setError("");
    setNotice("");
    setBusy("zip");
    try {
      const result = await api(`public/${token}/archive`, {
        method: "POST",
      });
      downloadZipWhenReady.current = true;
      setZipRequested(true);
      qc.setQueryData(["archive", token], result);
      qc.invalidateQueries({
        queryKey: ["archive", token],
      });
    } catch (e) {
      downloadZipWhenReady.current = false;
      setError(e.message);
    } finally {
      setBusy("");
    }
  }
  const protectedPage = transfer.error?.status === 423;
  if (protectedPage)
    return (
      <section className="rounded-xl p-4 border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 mx-auto my-4 max-w-md [&>h1]:text-2xl">
        <Lock size={32} className="text-violet-600 dark:text-violet-400 mb-3" />
        <h1 className="mb-2 text-2xl leading-tight font-bold tracking-tight md:text-3xl">
          A little extra privacy.
        </h1>
        <p className="mb-4 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
          The sender protected this transfer. Enter its password to continue.
        </p>
        <form onSubmit={unlock}>
          <label className="mb-3 block [&>span]:mb-1.5 [&>span]:block [&>span]:text-sm [&>span]:font-medium [&>small]:mt-1 [&>small]:block [&>small]:text-xs [&>small]:text-slate-500 dark:[&>small]:text-slate-400">
            <span>Transfer password</span>
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-2 focus:outline-offset-1 focus:outline-violet-500 disabled:opacity-50 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </label>
          {error && (
            <p
              role="alert"
              className="my-3 rounded-lg p-3 text-sm leading-relaxed wrap-anywhere bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
            >
              {error}
            </p>
          )}
          <button className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-transparent bg-violet-600 text-white hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-600 w-full">
            <Lock size={16} aria-hidden="true" />Unlock transfer
          </button>
        </form>
        <Link href="/abuse" className="mt-3 inline-flex min-h-9 items-center gap-1.5 text-sm text-violet-700 underline dark:text-violet-300"><Flag size={16} aria-hidden="true" />Report this transfer</Link>
      </section>
    );
  const state = transfer.error?.data?.state || transfer.data?.state;
  if (["processing", "uploading"].includes(state))
    return (
      <><TransferProcessing state={state} transfer={transfer.data?.data} delayed={transfer.data?.delayed} /><Link href="/abuse" className="mt-3 inline-flex min-h-9 items-center gap-1.5 text-sm text-violet-700 underline dark:text-violet-300"><Flag size={16} aria-hidden="true" />Report this transfer</Link></>
    );
  if (transfer.error)
    return (
      <div className="rounded-xl p-4 border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 text-center [&>svg]:mx-auto [&>svg]:mb-3 [&>svg]:text-violet-500 [&>input]:my-3">
        <Lock size={42} />
        <h1 className="mb-2 text-2xl leading-tight font-bold tracking-tight md:text-3xl">
          This delivery is unavailable.
        </h1>
        <p className="mb-4 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
          {state === "expired"
            ? "This transfer has expired."
            : transfer.error.message}{" "}
          Contact the sender for a new link.
        </p>
        <Link href="/abuse" className="inline-flex min-h-9 items-center gap-1.5 text-sm text-violet-700 underline dark:text-violet-300"><Flag size={16} aria-hidden="true" />Report this transfer</Link>
      </div>
    );
  if (!transfer.data) return <p role="status">Opening your transfer…</p>;
  const t = transfer.data.data;
  if (!t) return null;
  const limited = t.download_limit && t.download_count >= t.download_limit;
  return (
    <>
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-widest uppercase text-violet-600 dark:text-violet-400">
        A SPECIAL DELIVERY
      </div>
      <h1 className="mb-2 text-2xl leading-tight font-bold tracking-tight wrap-anywhere md:text-3xl">
        {t.title}
      </h1>
      <p className="mb-4 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
        {t.files.length} files ·{" "}
        {bytes(t.files.reduce((n, f) => n + f.size, 0))} · Expires{" "}
        {new Date(t.expires_at).toLocaleString()}
      </p>
      {t.message && (
        <div className="my-3 rounded-lg p-3 text-sm leading-relaxed wrap-anywhere bg-violet-50 dark:bg-violet-950/50">
          {t.message}
        </div>
      )}
      {limited && (
        <div
          className="my-3 rounded-lg p-3 text-sm leading-relaxed wrap-anywhere bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
          role="alert"
        >
          The download limit has been reached. Ask the sender to update the
          limit or create a new transfer.
        </div>
      )}
      {error && (
        <div
          className="my-3 rounded-lg p-3 text-sm leading-relaxed wrap-anywhere bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
          role="alert"
        >
          {error}
        </div>
      )}
      {notice && (
        <div
          className="my-3 rounded-lg p-3 text-sm leading-relaxed wrap-anywhere bg-violet-50 dark:bg-violet-950/50"
          role="status"
        >
          {notice}
        </div>
      )}
      <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 sm:p-4">
        {t.files.map((f) => (
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-2 border-b border-slate-200 py-3 first:pt-0 last:border-0 dark:border-slate-800 sm:flex sm:items-center" key={f.id}>
            <span className="flex shrink-0 rounded-lg bg-violet-50 p-2 text-violet-600 dark:bg-violet-950/50 dark:text-violet-400"><FileText size={22} aria-hidden="true" /></span>
            <div className="min-w-0 flex-1">
              <strong className="block text-sm leading-relaxed wrap-anywhere">{f.relative_path || f.name}</strong>
              <p className="mt-0.5 text-xs leading-relaxed wrap-anywhere text-slate-500 dark:text-slate-400">{bytes(f.size)} &middot; {f.mime || "File"}</p>
            </div>
            <div className="col-span-2 flex min-w-0 flex-wrap items-center justify-between gap-2 sm:shrink-0 sm:justify-end">
              <button type="button" onClick={() => openReport(f)} aria-controls="transfer-report" aria-expanded={report && reportedFile?.id === f.id} aria-label={`Report this file: ${f.relative_path || f.name}`} className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-violet-500 dark:text-slate-400 dark:hover:bg-slate-800"><Flag size={14} aria-hidden="true" /><span>Report<span className="hidden sm:inline"> this file</span></span></button>
              <div className="flex shrink-0 items-center gap-1.5">
                {(f.preview || ["application/pdf", "audio/mpeg", "audio/ogg", "audio/wav", "video/mp4", "video/webm"].includes(f.mime)) && (
                  <button type="button" className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800" aria-label={`Preview ${f.name}`} onClick={() => showPreview(f)}><Eye size={18} aria-hidden="true" /></button>
                )}
                <ActionButton icon={Download} variant="primary" disabled={!!busy || !!limited} busy={busy === f.id} onClick={() => download(f.id)}>Download</ActionButton>
              </div>
            </div>
          </div>
        ))}
        <div className="my-4 border-t border-slate-200 dark:border-slate-800" />
        <div className="my-3 flex flex-wrap items-center gap-2">
          {archive.data?.state === "ready" ? (
            <button
              className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              disabled={!!busy || !!limited}
              onClick={() => download("archive")}
            >
              <Download size={17} />
              Download ZIP
            </button>
          ) : (
            <button
              className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              disabled={
                !!busy || !!limited || (["queued", "generating"].includes(archive.data?.state) && !archive.data?.delayed && !archive.error)
              }
              onClick={zip}
            >
              <Archive size={17} />
              {busy === "zip" ? "Preparing ZIP…" : archive.data?.state === "failed" || archive.data?.delayed ? "Retry ZIP preparation" : ["queued", "generating"].includes(archive.data?.state) ? "Preparing ZIP…" : "Download all as ZIP"}
            </button>
          )}
          <button
            className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            type="button"
            aria-controls="transfer-report"
            aria-expanded={report && !reportedFile}
            onClick={() => openReport()}
          >
            <Flag size={16} />
            Report this transfer
          </button>
        </div>
        {["queued", "generating"].includes(archive.data?.state) && <p role="status" className="mb-3 text-sm text-slate-500 dark:text-slate-400">{archive.data?.delayed ? "ZIP preparation is taking longer than usual. You can retry preparation or download files individually. If this continues, contact support." : zipRequested ? "Your ZIP is being prepared. Keep this page open; the download will start when it is ready." : "Your ZIP is being prepared. Download ZIP will appear here when it is ready."}</p>}
        {archive.data?.state === "failed" && <p role="alert" className="mb-3 text-sm text-rose-700 dark:text-rose-300">ZIP preparation failed. Retry preparation or download files individually.</p>}
        <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Each file or ZIP download authorization uses one download. Previews
          and ZIP preparation do not.{" "}
          {t.download_limit
            ? `${t.download_count} of ${t.download_limit} used.`
            : ""}{" "}
          Authorization is not proof of delivery.
        </p>
        {archive.error && (
          <p className="my-3 rounded-lg p-3 text-sm leading-relaxed wrap-anywhere bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
            {archive.error.message}
          </p>
        )}
      </div>
      <TransferShare token={token} />
      {preview && (
        <div className="rounded-xl p-4 border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 mt-3">
          <button
            className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            onClick={() => setPreview(null)}
          >
            <X size={16} aria-hidden="true" />Close preview
          </button>
          <img
            className="mx-auto my-3 block max-h-[65vh] max-w-full rounded-lg"
            src={preview}
            alt="Selected file preview"
          />
        </div>
      )}
      {report && <TransferReportForm key={`${token}:${reportedFile?.id || "all"}`} token={token} file={reportedFile} focusRequest={reportRequest} onClose={() => setReport(false)} onSent={message => { setReport(false); setNotice(message); }} />}
      <div className="mt-3 flex items-start gap-2 text-xs leading-relaxed [&>svg]:shrink-0 [&>svg]:text-violet-500 [&_strong]:mb-0.5 [&_strong]:block [&_strong]:text-sm [&_strong]:text-slate-700 dark:[&_strong]:text-slate-200 text-slate-500 dark:text-slate-400">
        <FileText size={20} />
        <div>
          <strong>{t.files.every((file) => file.malware_scanned === true) ? "Malware checks completed" : "Not verified as malware-free"}</strong>
          {t.files.every((file) => file.malware_scanned === true) ? "Scanning cannot guarantee safety. " : "Files may be unscanned and can contain harmful content. "}
          Download only files you expect and trust.
        </div>
      </div>
    </>
  );
}
