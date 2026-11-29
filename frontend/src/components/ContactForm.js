"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { api } from "@/lib/api";

const field = "mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-800 focus:outline-2 focus:outline-violet-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100";

export default function ContactForm() {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    setBusy(true);
    setError("");
    try {
      await api("contact", { method: "POST", body });
      form.reset();
      setSent(true);
    } catch (error) {
      setError(error.status === 429 ? "Too many messages. Please wait a minute before trying again." : error.message);
    } finally { setBusy(false); }
  }
  if (sent) return <div role="status" className="rounded-lg bg-violet-50 p-3 dark:bg-violet-950/50"><h3>Message received</h3><p>Your message is in the MaFolder support inbox. The operator can use your email address to follow up.</p><button type="button" onClick={() => setSent(false)} className="mt-3 text-sm font-semibold text-violet-700 underline dark:text-violet-300">Send another message</button></div>;
  return <form onSubmit={submit} className="space-y-3">
    <label className="block text-sm font-medium">Your name<input name="name" autoComplete="name" required maxLength={100} className={field} /></label>
    <label className="block text-sm font-medium">Email address<input name="email" type="email" autoComplete="email" required maxLength={254} className={field} /></label>
    <div><label htmlFor="contact-topic" className="block text-sm font-medium">Topic</label><div className="relative"><select id="contact-topic" name="topic" required className={`${field} appearance-none pr-10`}><option value="support">Transfer support</option><option value="privacy">Privacy request</option><option value="copyright">Copyright concern</option><option value="abuse">Abuse report</option><option value="feedback">Feedback</option></select><ChevronDown size={16} aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500" /></div></div>
    <label className="block text-sm font-medium">Message<textarea name="message" required minLength={20} maxLength={5000} rows={6} aria-describedby="contact-message-help" className={`${field} resize-y`} /></label>
    <p id="contact-message-help" className="text-sm">Use 20–5,000 characters. Your details are used to handle this request, as described in the <Link href="/privacy">Privacy Policy</Link>.</p>
    {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/50 dark:text-rose-200">{error}</p>}
    <button type="submit" disabled={busy} className="rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50">{busy ? "Sending…" : "Send message"}</button>
  </form>;
}
