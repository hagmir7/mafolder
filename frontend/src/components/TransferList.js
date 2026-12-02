"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { FileText, FolderOpen, Plus, Search, ChevronLeft, ChevronRight, Mail, LogIn, KeyRound } from "lucide-react";
import { api, bytes } from "@/lib/api";
export default function TransferList({ fileMode = false }) {
  const [q, setQ] = useState(""),
    [state, setState] = useState(""),
    [page, setPage] = useState(1);
  const transfers = useQuery({
    queryKey: ["transfers", q, state, page],
    queryFn: () =>
      api(`transfers?q=${encodeURIComponent(q)}&state=${state}&page=${page}`),
  });
  const me = useQuery({
    queryKey: ["me"],
    queryFn: () => api("auth/me"),
    retry: false,
  });
  if (me.error?.status === 401 || (me.isSuccess && !me.data?.user))
    return (
      <div className="rounded-xl p-4 text-center border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 [&>svg]:mx-auto [&>svg]:mb-2 [&>svg]:text-violet-400 [&>p]:my-1 [&>p]:text-sm [&>p]:text-slate-500 dark:[&>p]:text-slate-400">
        <FolderOpen size={32} />
        <h1 className="mb-2 text-2xl leading-tight font-bold tracking-tight md:text-3xl">
          Your workspace is waiting.
        </h1>
        <p>Log in to manage your transfers and files.</p>
        <div className="my-3 flex flex-wrap items-center gap-2 justify-center">
          <Link
            href="/login"
            className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-transparent bg-violet-600 text-white hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-600"
          >
            <LogIn size={16} aria-hidden="true" />Log in
          </Link>
          <Link
            href="/manage"
            className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <KeyRound size={16} aria-hidden="true" />Manage guest transfers
          </Link>
        </div>
      </div>
    );
  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 [&>div>p]:mb-0">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-widest uppercase text-violet-600 dark:text-violet-400">
            YOUR WORKSPACE
          </div>
          <h1 className="mb-2 text-2xl leading-tight font-bold tracking-tight md:text-3xl">
            {fileMode ? "My files" : "Transfer overview"}
          </h1>
          <p className="mb-4 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            {fileMode
              ? "Find files across your transfers."
              : "Your transfers, their activity, and room for what’s next."}
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-transparent bg-violet-600 text-white hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-600"
        >
          <Plus size={16} />
          New transfer
        </Link>
      </div>
      {me.data && !me.data.user.email_verified_at && <VerifyNotice />}
      {me.data && (
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl p-4 border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 [&>strong]:mt-1 [&>strong]:block [&>strong]:text-2xl [&>span]:text-sm [&>span]:text-slate-500 dark:[&>span]:text-slate-400">
            <span>Storage in use / reserved</span>
            <strong>{bytes(me.data.storage_bytes)}</strong>
          </div>
          <div className="rounded-xl p-4 border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 [&>strong]:mt-1 [&>strong]:block [&>strong]:text-2xl [&>span]:text-sm [&>span]:text-slate-500 dark:[&>span]:text-slate-400">
            <span>Available storage</span>
            <strong>
              {bytes(Math.max(0, me.data.quota_bytes - me.data.storage_bytes))}
            </strong>
          </div>
          <div className="rounded-xl p-4 border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 [&>strong]:mt-1 [&>strong]:block [&>strong]:text-2xl [&>span]:text-sm [&>span]:text-slate-500 dark:[&>span]:text-slate-400">
            <span>Matching transfers</span>
            <strong>{transfers.data?.meta.total ?? "…"}</strong>
          </div>
        </div>
      )}
      <div className="mb-4 flex flex-wrap gap-3 [&>input]:min-w-0 [&>input]:flex-1 [&>select]:w-full sm:[&>select]:w-40">
        <input
          aria-label="Search transfers"
          placeholder="Search transfers by title…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-2 focus:outline-offset-1 focus:outline-violet-500 disabled:opacity-50 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
        <select
          aria-label="Filter by status"
          value={state}
          onChange={(e) => {
            setState(e.target.value);
            setPage(1);
          }}
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-2 focus:outline-offset-1 focus:outline-violet-500 disabled:opacity-50 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 pr-8"
        >
          <option value="">All statuses</option>
          {[
            "ready",
            "uploading",
            "processing",
            "expired",
            "failed",
            "revoked",
          ].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      {transfers.isPending && <p role="status">Loading your transfers…</p>}
      {transfers.error && (
        <p
          className="my-3 rounded-lg p-3 text-sm leading-relaxed wrap-anywhere bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
          role="alert"
        >
          {transfers.error.message}
        </p>
      )}
      {transfers.data?.data.length === 0 && (
        <div className="rounded-xl p-4 text-center border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 [&>svg]:mx-auto [&>svg]:mb-2 [&>svg]:text-violet-400 [&>p]:my-1 [&>p]:text-sm [&>p]:text-slate-500 dark:[&>p]:text-slate-400">
          <FolderOpen size={30} />
          <h2 className="mb-2 text-base font-semibold tracking-tight">
            No transfers here yet.
          </h2>
          <p>Create a transfer to give your files somewhere to go.</p>
        </div>
      )}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white py-1 dark:border-slate-800 dark:bg-slate-900">
        {transfers.data?.data.map((t) =>
          fileMode ? (
            t.files.map((f) => (
              <Link
                className="grid grid-cols-[2rem_minmax(0,1fr)] items-start gap-x-2.5 gap-y-2 border-b border-slate-200 px-3 py-3 transition-colors last:border-0 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-violet-500 sm:flex sm:items-center sm:gap-3 dark:border-slate-800 dark:hover:bg-slate-800/50"
                key={f.id}
                href={`/manage/${t.id}`}
              >
                <span className="flex shrink-0 rounded-lg bg-violet-50 p-1.5 text-violet-600 sm:p-2 dark:bg-violet-950/50 dark:text-violet-400">
                  <FileText size={20} />
                </span>
                <span className="min-w-0 flex-1 [&_strong]:block [&_strong]:text-sm [&_strong]:wrap-anywhere [&_small]:mt-1 [&_small]:block [&_small]:text-xs [&_small]:leading-relaxed [&_small]:wrap-anywhere [&_small]:text-slate-500 dark:[&_small]:text-slate-400">
                  <strong>{f.name}</strong>
                  <small>
                    {t.title} · {bytes(f.size)}
                  </small>
                </span>
                <span
                  className="col-start-2 inline-flex shrink-0 items-center justify-self-start rounded-full bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-600 capitalize dark:bg-violet-950/50 dark:text-violet-400"
                  data-transfer-state=""
                >
                  {f.state}
                </span>
              </Link>
            ))
          ) : (
            <Link
              className="grid grid-cols-[2rem_minmax(0,1fr)] items-start gap-x-2.5 gap-y-2 border-b border-slate-200 px-3 py-3 transition-colors last:border-0 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-violet-500 sm:flex sm:items-center sm:gap-3 dark:border-slate-800 dark:hover:bg-slate-800/50"
              key={t.id}
              href={`/manage/${t.id}`}
            >
              <span className="flex shrink-0 rounded-lg bg-violet-50 p-1.5 text-violet-600 sm:p-2 dark:bg-violet-950/50 dark:text-violet-400">
                <FolderOpen size={20} />
              </span>
              <span className="min-w-0 flex-1 [&_strong]:block [&_strong]:text-sm [&_strong]:wrap-anywhere [&_small]:mt-1 [&_small]:flex [&_small]:flex-wrap [&_small]:gap-x-1 [&_small]:text-xs [&_small]:leading-relaxed [&_small]:text-slate-500 dark:[&_small]:text-slate-400">
                <strong>{t.title}</strong>
                <small>
                  <span>{t.files.length} {t.files.length === 1 ? "file" : "files"}</span>
                  <span>· {bytes(t.files.reduce((n, f) => n + f.size, 0))}</span>
                  <span>· {t.download_count} authorizations</span>
                </small>
              </span>
              <span className="col-start-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 sm:shrink-0 sm:justify-end">
                <span
                  className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize bg-violet-50 dark:bg-violet-950/50 text-violet-600 dark:text-violet-400"
                  data-transfer-state=""
                >
                  {t.state}
                </span>
                <span className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Expires {new Date(t.expires_at).toLocaleDateString()}
                </span>
              </span>
            </Link>
          ),
        )}
      </div>
      {transfers.data && (
        <div className="mt-4 flex items-center justify-center gap-3 text-sm">
          <button
            className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft size={16} aria-hidden="true" />Previous
          </button>
          <span>
            Page {page} of {transfers.data.meta.last_page}
          </span>
          <button
            className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            disabled={page >= transfers.data.meta.last_page}
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight size={16} aria-hidden="true" />Next
          </button>
        </div>
      )}
    </>
  );
}
function VerifyNotice() {
  const [message, setMessage] = useState("");
  return (
    <div className="my-3 rounded-lg p-3 text-sm leading-relaxed wrap-anywhere bg-violet-50 dark:bg-violet-950/50">
      Verify your email to keep your account secure.{" "}
      <button
        className="text-sm font-medium hover:underline text-violet-600 dark:text-violet-400"
        onClick={async () => {
          try {
            const r = await api("auth/verification-notification", {
              method: "POST",
            });
            setMessage(r.message);
          } catch (e) {
            setMessage(e.message);
          }
        }}
      >
        <Mail size={16} aria-hidden="true" className="mr-1 inline-block align-middle" />Send verification email
      </button>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
