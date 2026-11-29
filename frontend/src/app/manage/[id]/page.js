"use client";

import { use, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { FileText, Copy, Save, ShieldBan, Trash2, ArrowUpRight, Play } from "lucide-react";
import { api, bytes } from "@/lib/api";
export default function Page({ params }) {
  const { id } = use(params);
  const [key, setKey] = useState(null),
    [loaded, setLoaded] = useState(false),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  useEffect(() => {
    try {
      setKey(
        JSON.parse(localStorage.getItem("parcel-guests") || "[]").find(
          (g) => g.id === id,
        )?.key || "",
      );
    } catch {}
    setLoaded(true);
  }, [id]);
  const transfer = useQuery({
    queryKey: ["transfer", id, key],
    queryFn: () =>
      api(`transfers/${id}`, {
        management: key,
      }),
    enabled: loaded,
    refetchInterval: (q) =>
      ["processing", "uploading"].includes(q.state.data?.data.state)
        ? 4000
        : false,
  });
  const activity = useQuery({
    queryKey: ["activity", id, key],
    queryFn: () =>
      api(`transfers/${id}/activity`, {
        management: key,
      }),
    enabled: !!transfer.data,
  });
  async function action(method, body) {
    setBusy(true);
    setMessage("");
    try {
      await api(`transfers/${id}`, {
        method,
        body,
        management: key,
      });
      if (method === "DELETE") location.href = "/manage";
      else {
        setMessage("Transfer updated.");
        qc.invalidateQueries({
          queryKey: ["transfer", id],
        });
      }
    } catch (e) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (transfer.error)
    return (
      <div
        className="my-3 rounded-lg p-3 text-sm leading-relaxed wrap-anywhere bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
        role="alert"
      >
        {transfer.error.message}{" "}
        <Link
          href="/manage"
          className="text-sm font-medium hover:underline text-violet-600 dark:text-violet-400"
        >
          Enter guest credentials
        </Link>
      </div>
    );
  if (!transfer.data) return <p role="status">Loading transfer…</p>;
  const t = transfer.data.data;
  return (
    <>
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-widest uppercase text-violet-600 dark:text-violet-400">
        TRANSFER DETAILS
      </div>
      <h1 className="mb-2 text-2xl leading-tight font-bold tracking-tight md:text-3xl">
        {t.title}
      </h1>
      <p className="mb-4 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
        {t.files.length} files ·{" "}
        {bytes(t.files.reduce((n, f) => n + f.size, 0))} ·{" "}
        <span
          className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize bg-violet-50 dark:bg-violet-950/50 text-violet-600 dark:text-violet-400"
          data-transfer-state=""
        >
          {t.state}
        </span>
      </p>
      {message && (
        <p
          role="status"
          className="my-3 rounded-lg p-3 text-sm leading-relaxed wrap-anywhere bg-violet-50 dark:bg-violet-950/50"
        >
          {message}
        </p>
      )}
      <div className="my-3 flex flex-wrap items-center gap-2">
        <button
          className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          onClick={async () => {
            await navigator.clipboard.writeText(
              `${location.origin}/t/${t.token}`,
            );
            setMessage("Share link copied.");
          }}
        >
          <Copy size={16} />
          Copy share link
        </button>
        <Link
          href={`/t/${t.token}`}
          className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <ArrowUpRight size={16} aria-hidden="true" />Open recipient page
        </Link>
        {t.state === "uploading" && (
          <Link
            href="/"
            className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-transparent bg-violet-600 text-white hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-600"
          >
            <Play size={16} aria-hidden="true" />Resume upload
          </Link>
        )}
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(280px,1fr)]">
        <section>
          <div className="rounded-xl p-4 border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-2 text-base font-semibold tracking-tight">
              Files
            </h2>
            {t.files.map((f) => (
              <div
                className="flex items-center gap-3 border-b border-slate-200 py-3 last:border-0 dark:border-slate-800"
                key={f.id}
              >
                <span className="flex shrink-0 rounded-lg p-2 bg-violet-50 dark:bg-violet-950/50 text-violet-600 dark:text-violet-400">
                  <FileText size={20} />
                </span>
                <div className="min-w-0 flex-1 [&_strong]:block [&_strong]:text-sm [&_strong]:wrap-anywhere [&_small]:text-xs [&_small]:text-slate-500 dark:[&_small]:text-slate-400">
                  <strong>{f.name}</strong>
                  <small>{bytes(f.size)}</small>
                </div>
                <span
                  className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize bg-violet-50 dark:bg-violet-950/50 text-violet-600 dark:text-violet-400"
                  data-transfer-state=""
                >
                  {f.state}
                </span>
              </div>
            ))}
          </div>
          <div className="rounded-xl p-4 border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 mt-3">
            <h2 className="mb-2 text-base font-semibold tracking-tight">
              Download activity
            </h2>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {t.download_count} authorizations issued. This measures permission
              to download, not completed delivery.
            </p>
            {activity.data?.data.length ? (
              activity.data.data.map((a) => (
                <div
                  className="flex items-center gap-3 border-b border-slate-200 py-3 last:border-0 dark:border-slate-800"
                  key={a.id}
                >
                  <span className="min-w-0 flex-1 [&_strong]:block [&_strong]:text-sm [&_strong]:wrap-anywhere [&_small]:text-xs [&_small]:text-slate-500 dark:[&_small]:text-slate-400">
                    <strong>
                      {a.target === "archive"
                        ? "ZIP archive"
                        : t.files.find((f) => f.id === a.target)?.name ||
                          "File"}
                    </strong>
                    <small>{new Date(a.created_at).toLocaleString()}</small>
                  </span>
                </div>
              ))
            ) : (
              <p className="mb-4 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                No recent download authorizations.
              </p>
            )}
          </div>
          {key && (
            <div className="my-3 rounded-lg p-3 text-sm leading-relaxed wrap-anywhere bg-violet-50 dark:bg-violet-950/50">
              <strong>Keep these management credentials safe.</strong>
              <p>ID: {id}</p>
              <details>
                <summary>Show management key</summary>
                <code>{key}</code>
              </details>
              <small>Anyone with both values can manage this transfer.</small>
            </div>
          )}
        </section>
        <section className="rounded-xl p-4 border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-2 text-base font-semibold tracking-tight">
            Transfer settings
          </h2>
          <form
            key={t.updated_at || t.title}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const body = {
                title: f.get("title"),
                message: f.get("message"),
                download_limit: f.get("limit") ? Number(f.get("limit")) : null,
                notify: f.get("notify") === "on",
              };
              if (f.get("password")) body.password = f.get("password");
              if (f.get("remove_password")) body.password = null;
              if (f.get("days")) body.days = Number(f.get("days"));
              action("PATCH", body);
            }}
          >
            <label className="mb-3 block [&>span]:mb-1.5 [&>span]:block [&>span]:text-sm [&>span]:font-medium [&>small]:mt-1 [&>small]:block [&>small]:text-xs [&>small]:text-slate-500 dark:[&>small]:text-slate-400">
              <span>Title</span>
              <input
                name="title"
                maxLength={100}
                placeholder="Uses the first file name when blank"
                defaultValue={t.title}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-2 focus:outline-offset-1 focus:outline-violet-500 disabled:opacity-50 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="mb-3 block [&>span]:mb-1.5 [&>span]:block [&>span]:text-sm [&>span]:font-medium [&>small]:mt-1 [&>small]:block [&>small]:text-xs [&>small]:text-slate-500 dark:[&>small]:text-slate-400">
              <span>Message</span>
              <textarea
                name="message"
                maxLength={3000}
                defaultValue={t.message}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-2 focus:outline-offset-1 focus:outline-violet-500 disabled:opacity-50 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 min-h-16 resize-y"
              />
            </label>
            <label className="mb-3 block [&>span]:mb-1.5 [&>span]:block [&>span]:text-sm [&>span]:font-medium [&>small]:mt-1 [&>small]:block [&>small]:text-xs [&>small]:text-slate-500 dark:[&>small]:text-slate-400">
              <span>Extend expiration</span>
              <select
                name="days"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-2 focus:outline-offset-1 focus:outline-violet-500 disabled:opacity-50 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 pr-8"
              >
                <option value="">Keep current date</option>
                {[1, 3, 7, 14, 30].map((d) => (
                  <option key={d} value={d}>
                    {d} days from now
                  </option>
                ))}
              </select>
              <small>Current: {new Date(t.expires_at).toLocaleString()}</small>
            </label>
            <label className="mb-3 block [&>span]:mb-1.5 [&>span]:block [&>span]:text-sm [&>span]:font-medium [&>small]:mt-1 [&>small]:block [&>small]:text-xs [&>small]:text-slate-500 dark:[&>small]:text-slate-400">
              <span>Download authorization limit</span>
              <input
                name="limit"
                type="number"
                min={1}
                max={100000}
                defaultValue={t.download_limit}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-2 focus:outline-offset-1 focus:outline-violet-500 disabled:opacity-50 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="mb-3 block [&>span]:mb-1.5 [&>span]:block [&>span]:text-sm [&>span]:font-medium [&>small]:mt-1 [&>small]:block [&>small]:text-xs [&>small]:text-slate-500 dark:[&>small]:text-slate-400">
              <span>New password</span>
              <input
                type="password"
                name="password"
                minLength={8}
                autoComplete="new-password"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-2 focus:outline-offset-1 focus:outline-violet-500 disabled:opacity-50 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </label>
            {t.protected && (
              <label className="my-3 flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                <input
                  name="remove_password"
                  type="checkbox"
                  className="size-4 shrink-0 accent-violet-600 dark:accent-violet-400"
                />
                Remove password protection
              </label>
            )}
            <label className="my-3 flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
              <input
                type="checkbox"
                name="notify"
                defaultChecked={t.notify}
                className="size-4 shrink-0 accent-violet-600 dark:accent-violet-400"
              />
              Notify sender of downloads
            </label>
            <button
              className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-transparent bg-violet-600 text-white hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-600 w-full"
              disabled={
                busy || ["revoked", "deleted", "expired"].includes(t.state)
              }
            >
              <Save size={16} aria-hidden="true" />Save changes
            </button>
          </form>
          <div className="mt-4">
            <button
              className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 w-full"
              disabled={busy}
              onClick={() => {
                if (confirm("Revoke this transfer and queue file deletion?"))
                  action("PATCH", {
                    state: "revoked",
                  });
              }}
            >
              <ShieldBan size={16} aria-hidden="true" />Revoke access
            </button>
            <button
              className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-transparent bg-rose-700 text-white hover:bg-rose-800 w-full mt-3"
              disabled={busy}
              onClick={() => {
                if (confirm("Delete this transfer and its files?"))
                  action("DELETE");
              }}
            >
              <Trash2 size={16} aria-hidden="true" />Delete transfer
            </button>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Already-issued storage URLs can remain valid for up to 2 minutes.
            </p>
          </div>
        </section>
      </div>
    </>
  );
}
