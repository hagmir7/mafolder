"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { ShieldCheck, Users, Files, HardDrive, Flag, Mail, History, Search, RefreshCw, CheckCheck, ShieldBan, Trash2, UserCheck, UserRoundX, ChevronLeft, ChevronRight, Inbox, ArrowUpRight, CircleAlert, BookOpen } from "lucide-react";
import ActionButton from "@/components/ActionButton";
import { api, bytes } from "@/lib/api";

const tabs = [
  { id: "reports", label: "Reports", icon: Flag, description: "Review reported content and take appropriate action." },
  { id: "messages", label: "Messages", icon: Mail, description: "Respond to support requests and manage the contact inbox." },
  { id: "transfers", label: "Transfers", icon: Files, description: "Find transfers, inspect details, and manage availability." },
  { id: "users", label: "Users", icon: Users, description: "Review account access and manage user suspensions." },
  { id: "audit", label: "Activity log", icon: History, description: "Review recorded administrator actions." },
];
function Status({ value }) {
  const tone = ["ready", "active", "resolved"].includes(value) ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" : ["revoked", "failed", "suspended", "deleted"].includes(value) ? "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300" : "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300";
  return <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium capitalize ${tone}`}><span aria-hidden="true" className="size-1.5 rounded-full bg-current" />{value || "Unknown"}</span>;
}
export default function Page() {
  const [tab, setTab] = useState("reports");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [message, setMessage] = useState(null);
  const [pending, setPending] = useState("");
  const qc = useQueryClient();
  const summary = useQuery({ queryKey: ["admin-summary"], queryFn: async ({ signal }) => {
    const data = await api("admin/summary", { signal });
    if (!data || !["users", "transfers", "storage_bytes", "open_reports"].every(key => typeof data[key] === "number" && Number.isFinite(data[key]))) {
      throw new Error("The server returned invalid statistics. Please refresh again.");
    }
    return data;
  }, retry: false });
  const accessDenied = [401, 403].includes(summary.error?.status);
  const rows = useQuery({ queryKey: ["admin", tab, q, page], queryFn: async ({ signal }) => {
    const data = await api(`admin/${tab}?q=${encodeURIComponent(q)}&page=${page}`, { signal });
    if (!Array.isArray(data?.data)) throw new Error("The server returned invalid records. Please refresh again.");
    return data;
  }, enabled: !!summary.data && !accessDenied, retry: false });
  const active = tabs.find((item) => item.id === tab);
  const SectionIcon = active.icon;
  const lastPage = rows.data?.meta?.last_page || rows.data?.last_page || 1;
  const total = rows.data?.meta?.total ?? rows.data?.total;
  function selectTab(value) { setTab(value); setPage(1); setQ(""); setMessage(null); }
  async function refresh() {
    if (summary.isFetching || rows.isFetching) return;
    await Promise.allSettled([summary.refetch(), rows.refetch()]);
  }
  async function mutate(path, method, body) {
    if (pending) return;
    setPending(path); setMessage(null);
    try {
      await api(`admin/${path}`, { method, body });
      setMessage({ text: "Action completed and recorded in the activity log.", error: false });
      await Promise.all([qc.invalidateQueries({ queryKey: ["admin"] }), qc.invalidateQueries({ queryKey: ["admin-summary"] })]);
    } catch (error) { setMessage({ text: error.message, error: true }); }
    finally { setPending(""); }
  }
  if (summary.error && (!summary.data || accessDenied)) return <section role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"><ShieldBan className="mb-2 size-6" /><h1 className="text-lg font-semibold">{[401, 403].includes(summary.error.status) ? "Administrator access required" : "Unable to load administration"}</h1><p className="mt-1 text-sm">{[401, 403].includes(summary.error.status) ? "Sign in with an administrator account to manage this workspace." : summary.error.message}</p><ActionButton icon={RefreshCw} onClick={() => summary.refetch()} className="mt-3">Try again</ActionButton></section>;
  return <div className="space-y-4">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><p className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-violet-600 dark:text-violet-400"><ShieldCheck size={16} aria-hidden="true" />Administration</p><h1 className="text-2xl font-bold tracking-tight md:text-3xl">Admin dashboard</h1><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">A clear view of users, transfers, and your moderation queue.</p></div>
      <div className="flex flex-wrap gap-2">{summary.data && !accessDenied && <Link href="/admin/blog" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><BookOpen size={16} aria-hidden="true" />Manage blog</Link>}<ActionButton icon={RefreshCw} busy={summary.isFetching || rows.isFetching} onClick={refresh}>Refresh</ActionButton></div>
    </header>
    {summary.error && <p role="alert" className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"><CircleAlert size={18} className="mt-0.5 shrink-0" aria-hidden="true" /><span>Statistics could not be refreshed. Showing the last loaded values. {summary.error.message} Use Refresh to try again.</span></p>}
    <section aria-label="Workspace statistics" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {[
        { title: "Total users", value: summary.data?.users, icon: Users, target: "users", hint: "Manage account access" },
        { title: "Total transfers", value: summary.data?.transfers, icon: Files, target: "transfers", hint: "Browse shared transfers" },
        { title: "Committed storage", value: summary.data ? bytes(summary.data.storage_bytes) : null, icon: HardDrive, target: "transfers", hint: summary.data ? `${bytes(summary.data.reserved_bytes || 0)} reserved for uploads` : "Storage in use" },
        { title: "Open reports", value: summary.data?.open_reports, icon: Flag, target: "reports", hint: "Review reported content" },
      ].map(({ title, value, icon: Icon, target, hint }) => <button key={title} type="button" onClick={() => selectTab(target)} className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 text-left transition-colors hover:border-violet-300 focus-visible:outline-2 focus-visible:outline-violet-500 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-violet-700 sm:p-4"><div className="flex items-center justify-between gap-2"><span className="text-xs font-medium text-slate-500 dark:text-slate-400">{title}</span><span className="rounded-lg bg-violet-50 p-2 text-violet-600 dark:bg-violet-950/40 dark:text-violet-300"><Icon size={17} aria-hidden="true" /></span></div><strong className="mt-2 block truncate text-2xl font-bold tracking-tight">{value ?? "—"}</strong><span className="mt-1 block text-xs leading-relaxed text-slate-500 dark:text-slate-400">{hint}</span></button>)}
    </section>
    <section aria-labelledby="admin-records-title" className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <nav aria-label="Administration sections" className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-slate-50/70 p-2 dark:border-slate-800 dark:bg-slate-950/50">{tabs.map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-current={tab === id ? "page" : undefined} onClick={() => selectTab(id)} className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${tab === id ? "bg-violet-600 text-white shadow-sm" : "text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"}`}><Icon size={16} aria-hidden="true" />{label}{id === "reports" && summary.data?.open_reports > 0 && <span className={`rounded-full px-1.5 py-0.5 text-xs ${tab === id ? "bg-white/20" : "bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300"}`}>{summary.data.open_reports}</span>}</button>)}</nav>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-3 dark:border-slate-800 sm:p-4"><div><h2 id="admin-records-title" className="text-base font-semibold">{active.label}{total != null && <span className="ml-2 font-normal text-slate-400">{total}</span>}</h2><p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{active.description}</p></div>{["users", "transfers"].includes(tab) && <label className="relative w-full sm:max-w-xs"><span className="sr-only">Search {tab}</span><Search aria-hidden="true" size={17} className="pointer-events-none absolute left-3 top-3.5 text-slate-400" /><input type="search" value={q} maxLength={tab === "users" ? 100 : 150} onChange={(event) => { setQ(event.target.value); setPage(1); }} placeholder={tab === "users" ? "Search by email…" : "Search by transfer title…"} className="min-h-11 w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-base focus:outline-2 focus:outline-violet-500 sm:text-sm dark:border-slate-700 dark:bg-slate-950" /></label>}</div>
      {message && <p role={message.error ? "alert" : "status"} className={`m-3 flex items-start gap-2 rounded-lg p-3 text-sm ${message.error ? "bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200" : "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"}`}>{message.error ? <CircleAlert size={18} className="shrink-0" /> : <CheckCheck size={18} className="shrink-0" />}{message.text}</p>}
      {rows.isPending && <div role="status" className="space-y-3 p-4"><span className="text-sm text-slate-500">Loading records…</span>{[1, 2, 3].map((item) => <div key={item} aria-hidden="true" className="h-16 rounded-lg bg-slate-100 motion-safe:animate-pulse dark:bg-slate-800" />)}</div>}
      {rows.error && <div role="alert" className="p-4 text-sm text-rose-700 dark:text-rose-300"><p>{rows.error.message}</p><ActionButton icon={RefreshCw} onClick={() => rows.refetch()} className="mt-2">Retry loading</ActionButton></div>}
      {rows.data?.data.length === 0 && <div className="flex min-h-52 flex-col items-center justify-center gap-2 p-4 text-center"><span className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950"><Inbox size={28} className="text-slate-400" /></span><h3 className="font-semibold">{q ? "No matching records" : `No ${tab === "audit" ? "activity" : tab} to display`}</h3><p className="max-w-sm text-sm text-slate-500 dark:text-slate-400">{q ? "Try a different search or clear the current filter." : "New records will appear here when they are available."}</p>{q && <ActionButton icon={Search} onClick={() => { setQ(""); setPage(1); }}>Clear search</ActionButton>}</div>}
      <ul aria-label={`${active.label} records`} className="divide-y divide-slate-200 dark:divide-slate-800">{rows.data?.data.map((row) => <li key={row.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-start sm:p-4">
        <span aria-hidden="true" className="hidden rounded-lg bg-slate-50 p-2.5 text-slate-500 sm:block dark:bg-slate-950 dark:text-slate-400"><SectionIcon size={20} /></span>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2"><h3 className="min-w-0 break-words text-sm font-semibold [overflow-wrap:anywhere]">{tab === "reports" ? row.reason : tab === "messages" ? `${row.topic} · ${row.name}` : tab === "users" ? row.name : tab === "transfers" ? <Link href={`/manage/${row.id}`} className="inline-flex items-center gap-1 text-violet-700 hover:underline dark:text-violet-300">{row.title}<ArrowUpRight size={15} className="shrink-0" /></Link> : row.action}</h3>{tab !== "audit" && <Status value={tab === "users" ? row.suspended ? "suspended" : "active" : row.state} />}</div>
          <p className="break-words text-xs leading-relaxed text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">{tab === "reports" ? `Transfer ${row.transfer_id}` : tab === "messages" ? `${row.email} · ${new Date(row.created_at).toLocaleString()}` : tab === "users" ? row.email : tab === "transfers" ? `${row.files?.length || 0} files · ${row.id}` : `Admin ${row.user_id} · ${row.subject} · ${new Date(row.created_at).toLocaleString()}`}</p>
          {tab === "messages" && <><p className="whitespace-pre-wrap break-words text-sm leading-relaxed [overflow-wrap:anywhere]">{row.message}</p><a href={`mailto:${encodeURIComponent(row.email)}`} className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300"><Mail size={15} aria-hidden="true" />Reply by email</a></>}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 sm:max-w-64 sm:justify-end">
          {tab === "reports" && row.state === "open" && <><ActionButton icon={CheckCheck} disabled={!!pending} busy={pending === `reports/${row.id}/resolve`} onClick={() => mutate(`reports/${row.id}/resolve`, "POST")}>Resolve</ActionButton><ActionButton icon={ShieldBan} variant="danger" disabled={!!pending} onClick={() => { if (confirm("Revoke the reported transfer?")) mutate(`transfers/${row.transfer_id}/revoke`, "POST"); }}>Revoke transfer</ActionButton></>}
          {tab === "messages" && <>{row.state === "open" && <ActionButton icon={CheckCheck} disabled={!!pending} onClick={() => mutate(`messages/${row.id}/resolve`, "POST")}>Resolve message</ActionButton>}<ActionButton icon={Trash2} variant="danger" disabled={!!pending} onClick={() => { if (confirm("Permanently delete this contact message?")) mutate(`messages/${row.id}`, "DELETE"); }}>Delete message</ActionButton></>}
          {tab === "users" && <ActionButton icon={row.suspended ? UserCheck : UserRoundX} disabled={!!pending} busy={pending === `users/${row.id}`} onClick={() => mutate(`users/${row.id}`, "PATCH", { suspended: !row.suspended })}>{row.suspended ? "Restore" : "Suspend"}</ActionButton>}
          {tab === "transfers" && !["revoked", "deleted"].includes(row.state) && <ActionButton icon={ShieldBan} variant="danger" disabled={!!pending} onClick={() => { if (confirm("Revoke this transfer?")) mutate(`transfers/${row.id}/revoke`, "POST"); }}>Revoke</ActionButton>}
        </div>
      </li>)}</ul>
      {rows.data && <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-950/30"><p className="text-xs text-slate-500 dark:text-slate-400">Page <strong className="text-slate-700 dark:text-slate-200">{page}</strong> of {lastPage}</p><div className="flex gap-2"><ActionButton icon={ChevronLeft} disabled={page === 1 || rows.isFetching} onClick={() => setPage(page - 1)}>Previous</ActionButton><ActionButton icon={ChevronRight} disabled={page >= lastPage || rows.isFetching} onClick={() => setPage(page + 1)}>Next</ActionButton></div></div>}
    </section>
  </div>;
}
