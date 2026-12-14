"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Plus, Copy, Trash2, X, BookOpen, RefreshCw } from "lucide-react";
import ActionButton from "@/components/ActionButton";
import { api } from "@/lib/api";

const gb = value => `${(value / 1000000000).toFixed(2)} GB`;
export default function ApiKeys() {
  const client = useQueryClient();
  const [name, setName] = useState("");
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [revoking, setRevoking] = useState(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const session = useQuery({ queryKey: ["me"], queryFn: ({ signal }) => api("auth/me", { signal }), retry: false });
  const user = session.data?.user;
  const verified = !!user?.email_verified_at && !session.error;
  const keys = useQuery({ queryKey: ["api-keys"], queryFn: ({ signal }) => api("api-keys", { signal }), enabled: verified, retry: false, refetchInterval: 60000 });
  async function create(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      const result = await api("api-keys", { method: "POST", body: { name: name.trim() } });
      setSecret(result.key); setCopied(false); setName("");
      await client.invalidateQueries({ queryKey: ["api-keys"] });
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  async function revoke(key) {
    if (revoking) return;
    setRevoking(key.id); setError("");
    try {
      await api(`api-keys/${key.id}`, { method: "DELETE" });
      if (secret.startsWith(key.prefix)) setSecret("");
      await client.invalidateQueries({ queryKey: ["api-keys"] });
    } catch (failure) { setError(failure.message); }
    finally { setRevoking(null); }
  }
  if (session.isPending) return <p role="status" className="text-sm text-slate-500">Checking your account...</p>;
  if (session.error) return <div role="alert" className="rounded-xl border border-amber-200 p-3 text-sm"><p>We could not check your account. Please try again.</p><ActionButton icon={RefreshCw} onClick={() => session.refetch()} className="mt-2">Check account</ActionButton></div>;
  if (!user) return <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><h2 className="text-lg font-semibold">Connect your application</h2><p className="my-3 text-sm text-slate-500">Log in to create API keys and track each key's upload allowance.</p><Link href="/login" className="text-sm font-medium text-violet-600 hover:underline">Log in</Link><Link href="/register" className="ml-4 text-sm font-medium text-violet-600 hover:underline">Create account</Link></div>;
  if (!verified) return <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100"><h2 className="font-semibold">Verify your email first</h2><p className="mt-2">Confirm your account email before creating or using API keys.</p><Link href="/dashboard" className="mt-3 inline-block font-medium underline">Open dashboard to resend verification</Link><ActionButton icon={RefreshCw} onClick={() => session.refetch()} className="ml-3">Check verification</ActionButton></div>;
  const active = keys.data?.data?.filter(key => !key.revoked_at).length || 0;
  return <div className="space-y-4" data-nosnippet>
    {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950 dark:text-rose-200">{error}</p>}
    {secret && <section aria-label="New API key" className="rounded-xl border border-violet-200 bg-violet-50 p-3 dark:border-violet-900 dark:bg-violet-950/50"><div className="flex items-center justify-between gap-2"><h2 className="text-sm font-semibold">Save your API key now</h2><ActionButton icon={X} aria-label="Dismiss API key" onClick={() => setSecret("")} /></div><p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">This secret is shown once. Store it on your server. It will not appear again after leaving this page.</p><code className="my-3 block break-all rounded-lg bg-white p-3 text-xs dark:bg-slate-900" aria-label="API key secret">{secret}</code><ActionButton icon={Copy} onClick={async () => { try { await navigator.clipboard.writeText(secret); setCopied(true); } catch { setError("Select the displayed key and copy it manually."); } }}>{copied ? "Copied" : "Copy API key"}</ActionButton></section>}
    <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><h2 className="mb-3 flex items-center gap-2 text-base font-semibold"><KeyRound size={18} aria-hidden="true" />Create an API key</h2><form onSubmit={create} className="flex flex-col gap-2 sm:flex-row sm:items-end"><div className="min-w-0 flex-1"><label htmlFor="api-key-name" className="mb-1 block text-xs font-medium">Key name</label><input id="api-key-name" required maxLength={80} value={name} onChange={event => setName(event.target.value)} placeholder="My website integration" disabled={busy || !!secret} className="min-h-10 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" /></div><ActionButton type="submit" icon={Plus} variant="primary" busy={busy} disabled={!keys.isSuccess || active >= 5 || !!secret || !name.trim()}>Create key</ActionButton></form><p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{active} of 5 active keys. Each key includes a 10 GB lifetime upload allowance (10,000,000,000 bytes). Transfer creation counts declared bytes; cancellation, expiry, and deletion do not refund them. Your account storage quota also applies.</p>{secret && <p className="mt-2 text-xs text-violet-600 dark:text-violet-400">Save and dismiss the new key before creating another.</p>}</section>
    <section aria-labelledby="existing-api-keys"><div className="mb-3 flex items-center justify-between gap-2"><h2 id="existing-api-keys" className="text-base font-semibold">Your API keys</h2><ActionButton icon={RefreshCw} busy={keys.isFetching} onClick={() => keys.refetch()}>Refresh usage</ActionButton></div>{keys.isPending ? <p role="status" className="text-sm text-slate-500">Loading keys...</p> : keys.error ? <p role="alert" className="text-sm text-rose-700">Could not load your keys. Refresh to try again.</p> : !keys.data?.data?.length ? <p className="rounded-xl border border-slate-200 p-4 text-sm text-slate-500 dark:border-slate-800">No API keys yet. Create one to start integrating.</p> : <ul className="space-y-3">{keys.data.data.map(key => <li key={key.id} className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="break-words text-sm font-semibold">{key.name}</h3><p className="mt-1 font-mono text-xs text-slate-500">{key.prefix}...</p></div>{key.revoked_at ? <span className="rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-500 dark:bg-slate-800">Revoked</span> : <ActionButton icon={Trash2} aria-label={`Revoke ${key.name}`} busy={revoking === key.id} disabled={!!revoking} onClick={() => revoke(key)}>Revoke</ActionButton>}</div><div className="mt-3 flex flex-wrap justify-between gap-1 text-xs text-slate-500 dark:text-slate-400"><span>{gb(key.used_bytes)} used of {gb(key.limit_bytes)}</span><span>{gb(key.remaining_bytes)} remaining</span></div><progress aria-label={`${key.name} lifetime upload usage`} max={key.limit_bytes} value={key.used_bytes} className="mt-2 block h-1.5 w-full accent-violet-600" /><p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Last used: {key.last_used_at ? new Date(key.last_used_at).toLocaleString() : "Never"}. {key.remaining_bytes === 0 && !key.revoked_at ? "Allowance exhausted. Existing transfers remain manageable." : ""}</p></li>)}</ul>}</section>
    <Link href="/developers" className="inline-flex min-h-9 items-center gap-2 text-sm font-medium text-violet-600 hover:underline dark:text-violet-400"><BookOpen size={16} aria-hidden="true" />Read the developer documentation</Link>
  </div>;
}
