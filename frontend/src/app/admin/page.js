"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, bytes } from "@/lib/api";
import Link from "next/link";
export default function Page() {
  const [tab, setTab] = useState("reports"),
    [q, setQ] = useState(""),
    [page, setPage] = useState(1),
    [message, setMessage] = useState("");
  const qc = useQueryClient();
  const summary = useQuery({
    queryKey: ["admin-summary"],
    queryFn: () => api("admin/summary"),
    retry: false,
  });
  const rows = useQuery({
    queryKey: ["admin", tab, q, page],
    queryFn: () => api(`admin/${tab}?q=${encodeURIComponent(q)}&page=${page}`),
    enabled: !!summary.data,
  });
  async function mutate(path, method, body) {
    try {
      await api(`admin/${path}`, {
        method,
        body,
      });
      setMessage("Action recorded.");
      qc.invalidateQueries({
        queryKey: ["admin"],
      });
      qc.invalidateQueries({
        queryKey: ["admin-summary"],
      });
    } catch (e) {
      setMessage(e.message);
    }
  }
  if (summary.error)
    return (
      <div
        className="my-3 rounded-lg p-3 text-sm leading-relaxed wrap-anywhere bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
        role="alert"
      >
        Administrator access required.
      </div>
    );
  return (
    <>
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-widest uppercase text-violet-600 dark:text-violet-400">
        ADMINISTRATION
      </div>
      <h1 className="mb-2 text-2xl leading-tight font-bold tracking-tight md:text-3xl">
        Keep the workspace safe.
      </h1>
      <p className="mb-4 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
        Review reports, manage access, and inspect transfer activity.
      </p>
      {summary.data && (
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          {[
            ["Users", summary.data.users],
            ["Transfers", summary.data.transfers],
            ["Logical storage", bytes(summary.data.storage_bytes)],
            ["Open reports", summary.data.open_reports],
          ].map(([k, v]) => (
            <div
              className="rounded-xl p-4 border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 [&>strong]:mt-1 [&>strong]:block [&>strong]:text-2xl [&>span]:text-sm [&>span]:text-slate-500 dark:[&>span]:text-slate-400"
              key={k}
            >
              <span>{k}</span>
              <strong>{v}</strong>
            </div>
          ))}
        </div>
      )}
      <div className="my-3 flex flex-wrap items-center gap-2">
        {["reports", "messages", "transfers", "users", "audit"].map((t) => (
          <button
            key={t}
            className={
              tab === t
                ? "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-transparent bg-violet-600 text-white hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-600"
                : "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            }
            onClick={() => {
              setTab(t);
              setPage(1);
              setQ("");
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {["users", "transfers"].includes(tab) && (
        <label className="mb-3 block [&>span]:mb-1.5 [&>span]:block [&>span]:text-sm [&>span]:font-medium [&>small]:mt-1 [&>small]:block [&>small]:text-xs [&>small]:text-slate-500 dark:[&>small]:text-slate-400">
          <span>Search {tab}</span>
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-2 focus:outline-offset-1 focus:outline-violet-500 disabled:opacity-50 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </label>
      )}
      {message && (
        <p
          className="my-3 rounded-lg p-3 text-sm leading-relaxed wrap-anywhere bg-violet-50 dark:bg-violet-950/50"
          role="status"
        >
          {message}
        </p>
      )}
      {rows.isPending && <p>Loading records…</p>}
      {rows.error && (
        <p
          role="alert"
          className="my-3 rounded-lg p-3 text-sm leading-relaxed wrap-anywhere bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
        >
          {rows.error.message}
        </p>
      )}
      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {rows.data?.data.length === 0 && (
          <p className="mb-4 p-4 text-center text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            No matching records.
          </p>
        )}
        {rows.data?.data.map((row) => (
          <div
            className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-3 last:border-0 dark:border-slate-800"
            key={row.id}
          >
            <div className="min-w-0 flex-1 [&_strong]:block [&_strong]:text-sm [&_strong]:wrap-anywhere [&_small]:text-xs [&_small]:text-slate-500 dark:[&_small]:text-slate-400">
              {tab === "reports" ? (
                <>
                  <strong>{row.reason}</strong>
                  <small>
                    Transfer {row.transfer_id} · {row.state}
                  </small>
                </>
              ) : tab === "messages" ? (
                <>
                  <strong>{row.topic} · {row.name}</strong>
                  <small>{row.email} · {row.state} · {new Date(row.created_at).toLocaleString()}</small>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm">{row.message}</p>
                  <a className="mt-2 inline-block text-sm text-violet-700 underline dark:text-violet-300" href={`mailto:${encodeURIComponent(row.email)}`}>Reply by email</a>
                </>
              ) : tab === "users" ? (
                <>
                  <strong>{row.name}</strong>
                  <small>
                    {row.email} · {row.suspended ? "Suspended" : "Active"}
                  </small>
                </>
              ) : tab === "transfers" ? (
                <>
                  <Link
                    className="text-sm font-medium hover:underline text-violet-600 dark:text-violet-400"
                    href={`/manage/${row.id}`}
                  >
                    {row.title}
                  </Link>
                  <small>
                    {row.files.length} files · {row.state}
                  </small>
                </>
              ) : (
                <>
                  <strong>{row.action}</strong>
                  <small>
                    Admin {row.user_id} · {row.subject} ·{" "}
                    {new Date(row.created_at).toLocaleString()}
                  </small>
                </>
              )}
            </div>
            {tab === "reports" && row.state === "open" && (
              <>
                <button
                  className="inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  onClick={() => mutate(`reports/${row.id}/resolve`, "POST")}
                >
                  Resolve
                </button>
                <button
                  className="inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-transparent bg-rose-700 text-white hover:bg-rose-800"
                  onClick={() => {
                    if (confirm("Revoke the reported transfer?"))
                      mutate(`transfers/${row.transfer_id}/revoke`, "POST");
                  }}
                >
                  Revoke transfer
                </button>
              </>
            )}
            {tab === "messages" && (
              <div className="flex flex-wrap gap-2">
                {row.state === "open" && <button className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700" onClick={() => mutate(`messages/${row.id}/resolve`, "POST")}>Resolve message</button>}
                <button className="rounded-lg bg-rose-700 px-3 py-2 text-sm text-white" onClick={() => { if (confirm("Permanently delete this contact message?")) mutate(`messages/${row.id}`, "DELETE"); }}>Delete message</button>
              </div>
            )}
            {tab === "users" && (
              <button
                className="inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                onClick={() =>
                  mutate(`users/${row.id}`, "PATCH", {
                    suspended: !row.suspended,
                  })
                }
              >
                {row.suspended ? "Restore" : "Suspend"}
              </button>
            )}
            {tab === "transfers" && (
              <button
                className="inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-transparent bg-rose-700 text-white hover:bg-rose-800"
                onClick={() => {
                  if (confirm("Revoke this transfer?"))
                    mutate(`transfers/${row.id}/revoke`, "POST");
                }}
              >
                Revoke
              </button>
            )}
          </div>
        ))}
      </div>
      {rows.data && (
        <div className="mt-4 flex items-center justify-center gap-3 text-sm">
          <button
            className="inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </button>
          <span>Page {page}</span>
          <button
            className="inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            disabled={
              page >= (rows.data.meta?.last_page || rows.data.last_page)
            }
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </>
  );
}
