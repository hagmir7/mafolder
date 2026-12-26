"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Flag, Plus } from "lucide-react";
import { api } from "@/lib/api";
import ActionButton from "@/components/ActionButton";

const field = "mt-1 block w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base focus:outline-2 focus:outline-violet-500 dark:border-slate-700 dark:bg-slate-950 sm:text-sm";

export default function AbuseReportForm() {
  const [topic, setTopic] = useState("abuse");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);
  async function submit(event) {
    event.preventDefault();
    if (submitting.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setError("");
    let url;
    try {
      url = new URL(data.get("url").trim());
      if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || !/^\/t\/[^/]+\/?$/.test(url.pathname)) throw new Error();
      url.search = "";
      url.hash = "";
    } catch { setError("Enter the public transfer link, such as https://mafolder.com/t/your-link. Do not use a management or storage download link."); return; }
    const details = data.get("details").trim();
    if (details.length < 20) { setError("Please describe the concern in at least 20 characters."); return; }
    const message = `Transfer URL: ${url.href}\nFile: ${data.get("file").trim() || "Entire transfer"}\n\n${details}`;
    if (message.length > 5000) { setError("Your report is too long. Please shorten the details or send a formal notice by email."); return; }
    submitting.current = true;
    setBusy(true);
    try {
      await api("contact", { method: "POST", body: { name: data.get("name").trim(), email: data.get("email").trim(), topic, message } });
      form.reset();
      setSent(true);
    } catch (error) {
      setError(error.status === 429 ? "Too many messages. Please wait a minute and try again." : error.message);
    } finally { submitting.current = false; setBusy(false); }
  }
  if (sent) return <div role="status" className="rounded-lg bg-violet-50 p-3 dark:bg-violet-950/50"><h3>Report received</h3><p>Your report is in the MaFolder moderation inbox for review. We may contact you for more information. Submitting a report does not automatically remove a file.</p><ActionButton className="mt-3" icon={Plus} onClick={() => setSent(false)}>Submit another report</ActionButton></div>;
  return <form onSubmit={submit} className="space-y-3">
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block text-sm font-medium">Your name<input name="name" required maxLength={100} autoComplete="name" className={field} /></label>
      <label className="block text-sm font-medium">Email address<input name="email" type="email" required maxLength={254} autoComplete="email" className={field} /></label>
    </div>
    <div><label htmlFor="abuse-report-type" className="block text-sm font-medium">Report type</label><select id="abuse-report-type" value={topic} onChange={event => setTopic(event.target.value)} className={field}><option value="abuse">Abuse or harmful content</option><option value="copyright">Copyright / DMCA</option></select></div>
    <label className="block text-sm font-medium">Public transfer URL<input name="url" type="url" required maxLength={1200} placeholder="https://mafolder.com/t/..." aria-describedby="report-url-help" className={field} /></label>
    <p id="report-url-help" className="text-xs text-slate-500 dark:text-slate-400">Use the recipient's share link. Query parameters and fragments are removed before submission. Never paste a management key or password.</p>
    <label className="block text-sm font-medium">File name or folder path (optional)<input name="file" maxLength={300} className={field} /></label>
    <label className="block text-sm font-medium">Report details<textarea name="details" required minLength={20} maxLength={4200} rows={6} aria-describedby="report-details-help" className={field} /></label>
    <p id="report-details-help" className="text-sm text-slate-500 dark:text-slate-400">{topic === "copyright" ? "Identify the original work and the material you are reporting. For a formal DMCA notice, include all the information listed below, including contact details, declarations, and your electronic signature." : "Explain the concern and identify the affected file. Do not upload harmful content or include sensitive file contents."}</p>
    <p className="text-xs text-slate-500 dark:text-slate-400">We use your information to handle the report. Copyright notices and counter-notices may be shared with the affected parties as required to process them. See our <Link href="/privacy">Privacy Policy</Link>.</p>
    {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/50 dark:text-rose-200">{error}</p>}
    <ActionButton type="submit" icon={Flag} variant="primary" busy={busy}>{busy ? "Submitting..." : "Submit report"}</ActionButton>
  </form>;
}
