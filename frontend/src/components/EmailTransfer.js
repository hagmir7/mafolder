"use client";

import { useCallback, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { Mail, Send, ShieldCheck, LogIn, UserPlus, RefreshCw, CheckCircle2 } from "lucide-react";
import ActionButton from "@/components/ActionButton";
import Upload from "@/components/Upload";
import { api } from "@/lib/api";

export default function EmailTransfer() {
  const client = useQueryClient();
  const [recipient, setRecipient] = useState("");
  const [transfer, setTransfer] = useState(null);
  const [delivery, setDelivery] = useState(null);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const session = useQuery({ queryKey: ["me"], queryFn: ({ signal }) => api("auth/me", { signal }), retry: false });
  const user = session.data?.user;
  const verified = !!user?.email_verified_at && !session.error;
  const transferId = transfer?.data?.id;
  const readiness = useQuery({
    queryKey: ["email-transfer-ready", transferId],
    queryFn: ({ signal }) => api(`transfers/${transferId}`, { signal }),
    enabled: !!transferId && verified,
    retry: false,
    refetchInterval: query => query.state.error || !["uploading", "processing"].includes(query.state.data?.data?.state) ? false : 2500,
  });
  const deliveryKey = ["email-delivery", transferId, delivery?.id];
  const status = useQuery({
    queryKey: deliveryKey,
    queryFn: ({ signal }) => api(`transfers/${transferId}/email/${delivery.id}`, { signal }),
    enabled: !!delivery?.id && verified,
    initialData: delivery || undefined,
    refetchInterval: query => query.state.error || query.state.data?.state !== "queued" ? false : 2500,
    retry: false,
  });
  const state = status.data?.state;
  const complete = useCallback(value => {
    setTransfer(value);
    setDelivery(null);
    setError("");
  }, []);
  async function verify() {
    setError(""); setNotice(""); setVerifying(true);
    try { const result = await api("auth/verification-notification", { method: "POST" }); setNotice(result.message); }
    catch (failure) { setError(failure.message); }
    finally { setVerifying(false); }
  }
  async function send(event) {
    event.preventDefault();
    if (sending || readiness.data?.data?.state !== "ready") return;
    setSending(true); setError("");
    try {
      const result = await api(`transfers/${transferId}/email`, { method: "POST", body: { to: recipient.trim() } });
      client.setQueryData(["email-delivery", transferId, result.id], result);
      setDelivery(result);
    } catch (failure) {
      if (failure.data?.id && failure.data.state === "failed") {
        client.setQueryData(["email-delivery", transferId, failure.data.id], failure.data);
        setDelivery(failure.data);
      }
      setError(failure.message);
    } finally { setSending(false); }
  }
  const panel = "rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900";
  const input = "mt-1.5 min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base focus:outline-2 focus:outline-violet-500 disabled:opacity-60 sm:text-sm dark:border-slate-700 dark:bg-slate-950";
  if (session.isPending) return <div role="status" className={panel}>Checking your account…</div>;
  if (session.error && session.error.status !== 401) return <div role="alert" className={panel}><p>We could not check your account. Please try again.</p><ActionButton icon={RefreshCw} busy={session.isFetching} onClick={() => session.refetch()} className="mt-3">Check account again</ActionButton></div>;
  if (!user || session.error) return <section className={panel}><h2 className="flex items-center gap-2 text-base font-semibold"><Mail size={19} className="text-violet-500" aria-hidden="true" />Send from your own account</h2><p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">Log in or create an account, then verify your email before sending a transfer by email.</p><div className="mt-3 flex flex-wrap gap-2"><Link href="/login?next=%2Fsend-by-email" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-700"><LogIn size={16} aria-hidden="true" />Log in</Link><Link href="/register?next=%2Fsend-by-email" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><UserPlus size={16} aria-hidden="true" />Create account</Link></div></section>;
  return <div data-nosnippet className="space-y-4">
    {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">{error}</p>}
    {!verified ? <section className={panel}>
      <h2 className="flex items-center gap-2 text-base font-semibold"><ShieldCheck size={19} className="text-violet-500" aria-hidden="true" />Verify your email first</h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">Confirm that you own <strong className="wrap-anywhere">{user.email}</strong> before sending files by email. Open the verification link in your inbox, then check your verification here.</p>
      <div className="mt-3 flex flex-wrap gap-2"><ActionButton icon={Mail} busy={verifying} onClick={verify}>Send verification email</ActionButton><ActionButton icon={RefreshCw} busy={session.isFetching} onClick={() => session.refetch()}>Check verification</ActionButton></div>
      {notice && <p role="status" className="mt-3 text-sm text-violet-700 dark:text-violet-300">{notice}</p>}
    </section> : <>
      <form onSubmit={send} className={panel} aria-label="Email delivery">
        <h2 className="text-base font-semibold">Address your transfer</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="min-w-0"><div className="flex flex-wrap items-center gap-1.5"><label htmlFor="email-transfer-from" className="text-sm font-medium">From email</label><span className="text-xs text-emerald-700 dark:text-emerald-300">· Verified</span></div><input id="email-transfer-from" type="email" value={user.email} readOnly aria-describedby="email-transfer-from-help" className={`${input} text-slate-500`} /><p id="email-transfer-from-help" className="mt-1 text-xs text-slate-500 dark:text-slate-400">Your account email. Replies go to this address.</p></div>
          <div className="min-w-0"><label htmlFor="email-transfer-to" className="text-sm font-medium">To email</label><input id="email-transfer-to" type="email" required maxLength={254} autoComplete="off" autoCapitalize="none" spellCheck={false} value={recipient} onChange={event => { setRecipient(event.target.value); setError(""); }} disabled={sending || ["queued", "sent"].includes(state)} placeholder="recipient@example.com" aria-describedby="email-transfer-to-help" className={input} /><p id="email-transfer-to-help" className="mt-1 text-xs text-slate-500 dark:text-slate-400">Send only to someone expecting your files.</p></div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3"><ActionButton type="submit" icon={Send} variant="primary" busy={sending} disabled={readiness.data?.data?.state !== "ready" || ["sent", "cancelled"].includes(state)}>{sending ? "Sending…" : state === "failed" ? "Retry email" : state === "queued" ? "Send now" : "Send transfer link"}</ActionButton><p className="text-xs text-slate-500 dark:text-slate-400">{!transfer ? "Upload your files below, then send the email." : readiness.data?.data?.state === "ready" ? "Your files are ready to send." : "Waiting for your transfer to become ready…"}</p></div>
        {readiness.error && <div role="alert" className="mt-3 text-sm text-rose-700 dark:text-rose-300"><p>{readiness.error.message}</p><ActionButton icon={RefreshCw} onClick={() => readiness.refetch()} className="mt-2">Check transfer again</ActionButton></div>}
        {state && <p role="status" className={`mt-3 flex items-start gap-2 rounded-lg p-3 text-sm ${state === "sent" ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200" : "bg-violet-50 text-violet-800 dark:bg-violet-950/40 dark:text-violet-200"}`}><CheckCircle2 size={17} className="mt-0.5 shrink-0" aria-hidden="true" /><span className="wrap-anywhere">{state === "sent" ? `Email sent to ${status.data.to}. Check the spam folder if it does not arrive.` : state === "failed" ? "Email could not be sent. You can retry without uploading again." : state === "cancelled" ? "Email cancelled because the transfer or sender account is no longer available." : `Email to ${status.data.to} is waiting. Select Send now to try immediately.`}</span></p>}
        {status.error && <div role="alert" className="mt-3 text-sm text-rose-700 dark:text-rose-300"><p>We could not check delivery status. Your email may still be queued.</p><ActionButton icon={RefreshCw} onClick={() => status.refetch()} className="mt-2">Check delivery</ActionButton></div>}
        <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">We email a download link, not the files as attachments. Share any transfer password separately. Sent means the mail server accepted the message; inbox delivery is not guaranteed.</p>
      </form>
      <Upload embedded onComplete={complete} />
    </>}
  </div>;
}
