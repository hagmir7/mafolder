"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Flag, X } from "lucide-react";
import { api } from "@/lib/api";
import ActionButton from "@/components/ActionButton";

const field = "mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base focus:outline-2 focus:outline-violet-500 dark:border-slate-700 dark:bg-slate-950 sm:text-sm";

export default function TransferReportForm({ token, file, focusRequest, onClose, onSent }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const reasonInput = useRef(null);
  const formArea = useRef(null);
  const submitting = useRef(false);
  const context = file ? `File: ${(file.relative_path || file.name).slice(0, 900)}\nFile ID: ${file.id}\n\n` : "";
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      reasonInput.current?.focus({ preventScroll: true });
      formArea.current?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusRequest]);
  async function submit(event) {
    event.preventDefault();
    if (submitting.current) return;
    const data = new FormData(event.currentTarget);
    const reason = data.get("reason").trim();
    if (reason.length < 10) { setError("Please describe the concern in at least 10 characters."); return; }
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      await api(`public/${token}/reports`, { method: "POST", body: { reason: context + reason, email: data.get("email").trim() || null } });
      onSent("Your report has been received for review. Thank you for helping keep MaFolder safe.");
    } catch (error) {
      setError(error.status === 429 ? "Too many reports. Please wait a minute and try again." : error.message);
    } finally { submitting.current = false; setBusy(false); }
  }
  return <form ref={formArea} id="transfer-report" aria-labelledby="transfer-report-title" onSubmit={submit} className="mt-3 scroll-mt-28 space-y-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 sm:p-4">
    <h2 id="transfer-report-title" className="font-semibold">{file ? "Report this file" : "Report this transfer"}</h2>
    {file && <p className="text-sm wrap-anywhere text-slate-600 dark:text-slate-300">{file.relative_path || file.name}</p>}
    <p className="text-sm text-slate-500 dark:text-slate-400">Reports go to the moderation inbox. For formal copyright notices, see <Link href="/abuse#copyright" className="text-violet-700 underline dark:text-violet-300">Abuse &amp; DMCA</Link>.</p>
    <label className="block text-sm font-medium">Reason<textarea ref={reasonInput} name="reason" required minLength={10} maxLength={3000 - context.length} rows={4} className={field} /></label>
    <label className="block text-sm font-medium">Contact email (optional)<input name="email" type="email" autoComplete="email" maxLength={254} className={field} /></label>
    <p className="text-xs text-slate-500 dark:text-slate-400">Do not include passwords or harmful file contents. Your details are handled under our <Link href="/privacy" className="underline">Privacy Policy</Link>.</p>
    {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
    <div className="flex flex-wrap gap-2"><ActionButton type="submit" icon={Flag} variant="primary" busy={busy}>{busy ? "Submitting..." : "Submit report"}</ActionButton><ActionButton icon={X} disabled={busy} onClick={onClose}>Cancel</ActionButton></div>
  </form>;
}
