"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { Mail, Send, ShieldCheck, LogIn, UserPlus, RefreshCw, CheckCircle2, Plus, ArrowUpRight } from "lucide-react";
import ActionButton from "@/components/ActionButton";
import Upload from "@/components/Upload";
import { api } from "@/lib/api";

export default function EmailTransfer() {
  const client = useQueryClient();
  const [recipient, setRecipient] = useState("");
  const [preparedRecipient, setPreparedRecipient] = useState("");
  const [transfer, setTransfer] = useState(null);
  const [delivery, setDelivery] = useState(null);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadKey, setUploadKey] = useState(0);
  const [verifying, setVerifying] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const recipientInput = useRef(null);
  const attemptedTransfer = useRef(null);
  const inFlight = useRef(false);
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
  const status = useQuery({
    queryKey: ["email-delivery", transferId, delivery?.id],
    queryFn: ({ signal }) => api(`transfers/${transferId}/email/${delivery.id}`, { signal }),
    enabled: !!delivery?.id && verified,
    initialData: delivery || undefined,
    refetchInterval: query => query.state.error || query.state.data?.state !== "queued" ? false : 2500,
    retry: false,
  });
  const state = status.data?.state;
  const ready = readiness.data?.data?.state === "ready";
  const complete = useCallback(value => {
    setTransfer(previous => previous?.data?.id === value?.data?.id ? previous : value);
  }, []);
  const prepare = useCallback(() => {
    if (!recipientInput.current?.reportValidity()) return false;
    setPreparedRecipient(recipient.trim());
    setTransfer(null);
    setDelivery(null);
    setError("");
    attemptedTransfer.current = null;
    return true;
  }, [recipient]);
  const sendTransfer = useCallback(async (id, to) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    setError("");
    try {
      const result = await api(`transfers/${id}/email`, { method: "POST", body: { to } });
      client.setQueryData(["email-delivery", id, result.id], result);
      setDelivery(result);
    } catch (failure) {
      if (failure.data?.id && failure.data.state === "failed") {
        client.setQueryData(["email-delivery", id, failure.data.id], failure.data);
        setDelivery(failure.data);
      }
      setError(failure.message);
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }, [client]);
  useEffect(() => {
    if (!verified || !ready || !transferId || !preparedRecipient || attemptedTransfer.current === transferId) return;
    attemptedTransfer.current = transferId;
    void sendTransfer(transferId, preparedRecipient);
  }, [verified, ready, transferId, preparedRecipient, sendTransfer]);
  async function verify() {
    setError(""); setNotice(""); setVerifying(true);
    try { const result = await api("auth/verification-notification", { method: "POST" }); setNotice(result.message); }
    catch (failure) { setError(failure.message); }
    finally { setVerifying(false); }
  }
  function retry(event) {
    event.preventDefault();
    if (!ready || !transferId || !recipientInput.current?.reportValidity()) return;
    const to = recipient.trim();
    setPreparedRecipient(to);
    void sendTransfer(transferId, to);
  }
  function reset() {
    setTransfer(null); setDelivery(null); setPreparedRecipient(""); setRecipient(""); setError("");
    attemptedTransfer.current = null;
    setUploadKey(value => value + 1);
  }
  const panel = "rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900";
  const input = "mt-1.5 min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base focus:outline-2 focus:outline-violet-500 disabled:opacity-60 sm:text-sm dark:border-slate-700 dark:bg-slate-950";
  const link = "inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800";
  if (session.isPending) return <div role="status" className={panel}>Checking your account…</div>;
  if (session.error && session.error.status !== 401) return <div role="alert" className={panel}><p>We could not check your account. Please try again.</p><ActionButton icon={RefreshCw} busy={session.isFetching} onClick={() => session.refetch()} className="mt-3">Check account again</ActionButton></div>;
  if (!user || session.error) return <section className={panel}><h2 className="flex items-center gap-2 text-base font-semibold"><Mail size={19} className="text-violet-500" aria-hidden="true" /><span>Send from your own account</span></h2><p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">Log in or create an account, then verify your email before sending a transfer by email.</p><div className="mt-3 flex flex-wrap gap-2"><Link href="/login?next=%2Fsend-by-email" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-700"><LogIn size={16} aria-hidden="true" /><span>Log in</span></Link><Link href="/register?next=%2Fsend-by-email" className={link}><UserPlus size={16} aria-hidden="true" /><span>Create account</span></Link></div></section>;
  return <div data-nosnippet className="space-y-4">
    {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/40 dark:text-rose-200"><span>{error}</span></p>}
    {!verified ? <section className={panel}>
      <h2 className="flex items-center gap-2 text-base font-semibold"><ShieldCheck size={19} className="text-violet-500" aria-hidden="true" /><span>Verify your email first</span></h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">Confirm that you own <strong className="wrap-anywhere">{user.email}</strong> before sending files by email. Open the verification link in your inbox, then check your verification here.</p>
      <div className="mt-3 flex flex-wrap gap-2"><ActionButton icon={Mail} busy={verifying} onClick={verify}>Send verification email</ActionButton><ActionButton icon={RefreshCw} busy={session.isFetching} onClick={() => session.refetch()}>Check verification</ActionButton></div>
      {notice && <p role="status" className="mt-3 text-sm text-violet-700 dark:text-violet-300"><span>{notice}</span></p>}
    </section> : <>
      <form onSubmit={retry} className={panel} aria-label="Email delivery">
        <h2 className="text-base font-semibold">Address your transfer</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="min-w-0"><div className="flex flex-wrap items-center gap-1.5"><label htmlFor="email-transfer-from" className="text-sm font-medium">From email</label><span className="text-xs text-emerald-700 dark:text-emerald-300">· Verified</span></div><input id="email-transfer-from" type="email" value={user.email} readOnly aria-describedby="email-transfer-from-help" className={`${input} text-slate-500`} /><p id="email-transfer-from-help" className="mt-1 text-xs text-slate-500 dark:text-slate-400">Your account email. Replies go to this address.</p></div>
          <div className="min-w-0"><label htmlFor="email-transfer-to" className="text-sm font-medium">To email</label><input ref={recipientInput} id="email-transfer-to" type="email" required maxLength={254} autoComplete="off" autoCapitalize="none" spellCheck={false} value={recipient} onChange={event => { setRecipient(event.target.value); setError(""); }} disabled={uploading || sending || ["queued", "sent"].includes(state) || (!!transfer && !state)} placeholder="recipient@example.com" aria-describedby="email-transfer-to-help" className={input} /><p id="email-transfer-to-help" className="mt-1 text-xs text-slate-500 dark:text-slate-400">The link will be emailed automatically after upload preparation finishes.</p></div>
        </div>
        {state !== "sent" && <div className="mt-3 flex flex-wrap items-center gap-3">
          {(state === "failed" || state === "queued" || (error && ready)) && <ActionButton type="submit" icon={Send} variant="primary" busy={sending}>{sending ? "Sending…" : state === "queued" ? "Send now" : "Retry email"}</ActionButton>}
          <p role={sending || transfer ? "status" : undefined} className="text-xs text-slate-500 dark:text-slate-400"><span>{sending ? "Sending your download link…" : state === "failed" ? "Email failed. Retry without uploading your files again." : state === "queued" ? "This email is waiting. Select Send now to try again." : state === "cancelled" ? "Email cancelled because the transfer or sender is no longer available." : transfer ? "Upload complete. Preparing your files before sending the email…" : "Enter the recipient, choose files below, then select Upload and send."}</span></p>
        </div>}
        {readiness.error && <div role="alert" className="mt-3 text-sm text-rose-700 dark:text-rose-300"><p>{readiness.error.message}</p><ActionButton icon={RefreshCw} onClick={() => readiness.refetch()} className="mt-2">Check transfer again</ActionButton></div>}
        {status.error && <div role="alert" className="mt-3 text-sm text-rose-700 dark:text-rose-300"><p>We could not check delivery status.</p><ActionButton icon={RefreshCw} onClick={() => status.refetch()} className="mt-2">Check delivery</ActionButton></div>}
        <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">We email a download link, not an attachment. Share any password separately. Sent means the mail server accepted the message; inbox delivery is not guaranteed.</p>
      </form>
      {state === "sent" ? <section className={panel}>
        <div role="status" className="flex items-start gap-3 rounded-lg bg-emerald-50 p-3 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"><CheckCircle2 size={24} className="mt-0.5 shrink-0" aria-hidden="true" /><div className="min-w-0"><h2 className="text-lg font-semibold">Email sent successfully</h2><p className="mt-1 wrap-anywhere text-sm">Your download link was sent to <strong>{status.data.to}</strong>.</p><p className="mt-1 text-xs">Check the spam folder if it does not arrive.</p></div></div>
        <div className="mt-3 flex flex-wrap gap-2"><ActionButton icon={Plus} variant="primary" onClick={reset}>Send another transfer</ActionButton><Link href={`/manage/${transferId}`} className={link}><RefreshCw size={15} aria-hidden="true" /><span>Manage transfer</span></Link><Link href={`/t/${transfer.data.token}`} className={link}><ArrowUpRight size={15} aria-hidden="true" /><span>Open transfer</span></Link></div>
      </section> : <Upload key={uploadKey} embedded onComplete={complete} beforeCreate={prepare} onBusyChange={setUploading} submitLabel="Upload and send" />}
    </>}
  </div>;
}
