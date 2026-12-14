"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { api } from "@/lib/api";
import { Save, LogIn } from "lucide-react";
export default function SettingsForm() {
  const me = useQuery({
    queryKey: ["me"],
    queryFn: () => api("auth/me"),
    retry: false,
  });
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    const f = new FormData(e.currentTarget);
    const data = {
      name: f.get("name"),
      notify_downloads: f.get("notify") === "on",
    };
    if (f.get("password"))
      Object.assign(data, {
        current_password: f.get("current_password"),
        password: f.get("password"),
        password_confirmation: f.get("confirmation"),
      });
    try {
      await api("auth/profile", {
        method: "PATCH",
        body: data,
      });
      setMessage("Your preferences are saved.");
      qc.invalidateQueries({
        queryKey: ["me"],
      });
      e.target.reset();
    } catch (e) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (me.error || (me.isSuccess && !me.data?.user))
    return (
      <div className="rounded-xl p-4 text-center border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 [&>svg]:mx-auto [&>svg]:mb-2 [&>svg]:text-violet-400 [&>p]:my-1 [&>p]:text-sm [&>p]:text-slate-500 dark:[&>p]:text-slate-400">
        <h1 className="mb-2 text-2xl leading-tight font-bold tracking-tight md:text-3xl">
          Your settings.
        </h1>
        <Link
          className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-transparent bg-violet-600 text-white hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-600"
          href="/login"
        >
          <LogIn size={16} aria-hidden="true" />Log in
        </Link>
      </div>
    );
  if (!me.data) return <p>Loading settings…</p>;
  return (
    <>
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-widest uppercase text-violet-600 dark:text-violet-400">
        PERSONAL PREFERENCES
      </div>
      <h1 className="mb-2 text-2xl leading-tight font-bold tracking-tight md:text-3xl">
        Make yourself at home.
      </h1>
      <p className="mb-4 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
        Your profile, password, and download notifications.
      </p>
      <Link href="/api-keys" className="my-3 inline-flex min-h-9 items-center text-sm font-medium text-violet-600 hover:underline dark:text-violet-400">Manage API keys and usage</Link>
      <form
        className="rounded-xl p-4 border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 max-w-xl"
        onSubmit={save}
      >
        {message && (
          <p
            role="status"
            className="my-3 rounded-lg p-3 text-sm leading-relaxed wrap-anywhere bg-violet-50 dark:bg-violet-950/50"
          >
            {message}
          </p>
        )}
        <label className="mb-3 block [&>span]:mb-1.5 [&>span]:block [&>span]:text-sm [&>span]:font-medium [&>small]:mt-1 [&>small]:block [&>small]:text-xs [&>small]:text-slate-500 dark:[&>small]:text-slate-400">
          <span>Name</span>
          <input
            required
            name="name"
            defaultValue={me.data.user.name}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-2 focus:outline-offset-1 focus:outline-violet-500 disabled:opacity-50 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </label>
        <label className="mb-3 block [&>span]:mb-1.5 [&>span]:block [&>span]:text-sm [&>span]:font-medium [&>small]:mt-1 [&>small]:block [&>small]:text-xs [&>small]:text-slate-500 dark:[&>small]:text-slate-400">
          <span>Email</span>
          <input
            readOnly
            value={me.data.user.email}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-2 focus:outline-offset-1 focus:outline-violet-500 disabled:opacity-50 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </label>
        <label className="my-3 flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
          <input
            name="notify"
            type="checkbox"
            defaultChecked={me.data.user.notify_downloads}
            className="size-4 shrink-0 accent-violet-600 dark:accent-violet-400"
          />
          Email me about download authorizations
        </label>
        <div className="my-4 border-t border-slate-200 dark:border-slate-800" />
        <h2 className="mb-2 text-base font-semibold tracking-tight">
          Change password
        </h2>
        <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Leave these fields empty to keep your password.
        </p>
        <label className="mb-3 block [&>span]:mb-1.5 [&>span]:block [&>span]:text-sm [&>span]:font-medium [&>small]:mt-1 [&>small]:block [&>small]:text-xs [&>small]:text-slate-500 dark:[&>small]:text-slate-400">
          <span>Current password</span>
          <input
            name="current_password"
            type="password"
            autoComplete="current-password"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-2 focus:outline-offset-1 focus:outline-violet-500 disabled:opacity-50 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </label>
        <label className="mb-3 block [&>span]:mb-1.5 [&>span]:block [&>span]:text-sm [&>span]:font-medium [&>small]:mt-1 [&>small]:block [&>small]:text-xs [&>small]:text-slate-500 dark:[&>small]:text-slate-400">
          <span>New password</span>
          <input
            name="password"
            type="password"
            minLength={12}
            autoComplete="new-password"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-2 focus:outline-offset-1 focus:outline-violet-500 disabled:opacity-50 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </label>
        <label className="mb-3 block [&>span]:mb-1.5 [&>span]:block [&>span]:text-sm [&>span]:font-medium [&>small]:mt-1 [&>small]:block [&>small]:text-xs [&>small]:text-slate-500 dark:[&>small]:text-slate-400">
          <span>Confirm new password</span>
          <input
            name="confirmation"
            type="password"
            autoComplete="new-password"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-2 focus:outline-offset-1 focus:outline-violet-500 disabled:opacity-50 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </label>
        <button
          className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-transparent bg-violet-600 text-white hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-600"
          disabled={busy}
        >
          <Save size={16} aria-hidden="true" />Save preferences
        </button>
      </form>
    </>
  );
}
