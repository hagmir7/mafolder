"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { Smartphone, Monitor, Copy, RefreshCw, X, QrCode } from "lucide-react";
import { api } from "@/lib/api";
import { phoneUploadUrl } from "@/lib/devices";

const savedConnection = "mafolder-pc-connection";
const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800";

export default function DeviceReceiver() {
  const router = useRouter();
  const [connection, setConnection] = useState(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    try {
      const value = JSON.parse(sessionStorage.getItem(savedConnection));
      if (value?.id && value?.receiver_token && value?.upload_token && new Date(value.expires_at) > new Date()) setConnection(value);
    } catch {}
  }, []);
  useEffect(() => {
    setUrl(connection ? phoneUploadUrl(location.origin, connection.id, connection.upload_token) : "");
  }, [connection]);
  const receipt = useQuery({
    queryKey: ["device-receipt", connection?.id],
    queryFn: ({ signal }) => api(`device-sessions/${connection.id}`, { headers: { "X-Receiver-Token": connection.receiver_token }, signal }),
    enabled: !!connection,
    retry: false,
    refetchInterval: (query) => [404, 410].includes(query.state.error?.status) || query.state.data?.state === "received" ? false : 2500,
    refetchIntervalInBackground: true,
  });
  useEffect(() => {
    if (receipt.data?.state === "received") {
      try { sessionStorage.removeItem(savedConnection); } catch {}
      router.replace(`/t/${encodeURIComponent(receipt.data.transfer_token)}`);
    }
  }, [receipt.data, router]);
  const expired = [404, 410].includes(receipt.error?.status);
  async function start() {
    if (busy) return;
    setBusy(true); setError(""); setCopied(false);
    try {
      if (connection && !expired) await api(`device-sessions/${connection.id}`, { method: "DELETE", headers: { "X-Receiver-Token": connection.receiver_token } });
      const created = await api("device-sessions", { method: "POST", body: {} });
      if (!created?.id || !created.upload_token || !created.receiver_token || !Number.isFinite(Date.parse(created.expires_at))) throw new Error("The server could not create a phone connection. Please try again.");
      setConnection(created);
      try { sessionStorage.setItem(savedConnection, JSON.stringify(created)); } catch {}
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }
  async function close() {
    setBusy(true); setError("");
    try {
      if (!expired) await api(`device-sessions/${connection.id}`, { method: "DELETE", headers: { "X-Receiver-Token": connection.receiver_token } });
      setConnection(null); setCopied(false);
      try { sessionStorage.removeItem(savedConnection); } catch {}
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(url); setCopied(true); }
    catch { setError("Automatic copying is unavailable. Select and copy the phone upload link."); }
  }
  const local = url && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);
  return <section className="mx-auto max-w-4xl space-y-4">
    <header><div className="mb-2 flex items-center gap-2 text-sm font-medium text-violet-700 dark:text-violet-300"><Smartphone size={18} /><Monitor size={18} />PHONE TO PC</div><h1 className="text-2xl font-bold tracking-tight md:text-3xl">Transfer files from phone to PC with a QR code</h1><p className="mt-2 text-base text-slate-600 dark:text-slate-300">Scan the QR code with your phone, upload files in your browser, and download them on this computer. No app, cable, or account needed.</p></header>
    <ol className="grid gap-3 text-sm sm:grid-cols-3">{["Show a QR code on this PC", "Scan it with your phone camera", "Upload on your phone; receive here"].map((step, index) => <li key={step} className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"><span className="mr-2 font-semibold text-violet-600 dark:text-violet-400">{index + 1}.</span>{step}</li>)}</ol>
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      {!connection ? <div className="space-y-3"><p className="text-sm text-slate-600 dark:text-slate-300">Keep this page open on the PC where you want to receive your files. No account is required.</p><button type="button" disabled={busy} onClick={start} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-2.5 py-1.5 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50"><QrCode size={16} aria-hidden="true" />{busy ? "Creating connection…" : "Show QR code"}</button></div>
      : expired ? <div className="space-y-3"><h2 className="font-semibold">This connection has expired or closed.</h2><p className="text-sm text-slate-500">Create a new QR code and scan it again with your phone.</p><button type="button" disabled={busy} onClick={start} className={button}><RefreshCw size={16} />Create a new QR code</button></div>
      : <div className="flex flex-col gap-4 sm:flex-row"><div className="self-start rounded-xl border border-slate-200 bg-white p-2">{url && <QRCodeSVG value={url} size={216} marginSize={4} level="M" role="img" aria-label="Scan with your phone to upload to this PC" title="Upload from your phone" />}</div><div className="min-w-0 flex-1 space-y-3"><h2 className="text-lg font-semibold">Scan with your phone camera</h2><p role="status" className="text-sm text-violet-700 dark:text-violet-300">{receipt.data?.state === "received" ? "Files received. Opening your transfer…" : "Waiting for files from your phone…"}</p><p className="text-sm text-slate-600 dark:text-slate-300">This connection accepts one transfer and expires at {new Date(connection.expires_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}. Both devices need internet access.</p><label className="block text-sm font-medium">Phone upload link<input value={url} readOnly onFocus={(event) => event.target.select()} className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" /></label><div className="flex flex-wrap gap-2"><button type="button" onClick={copy} className={button}><Copy size={16} />{copied ? "Copied" : "Copy phone link"}</button><button type="button" onClick={close} disabled={busy} className={button}><X size={16} />Close connection</button></div><p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">Anyone who scans this QR can send a transfer to this PC. Share it only with the person sending the files. Files are shown here; they are not downloaded automatically.</p>{local && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">This QR points to localhost. For a real phone, open MaFolder using a reachable HTTPS address on both devices.</p>}</div></div>}
      {(error || (receipt.error && !expired)) && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/50 dark:text-rose-200">{error || "The connection could not refresh. We will keep trying while this page is open."}</p>}
    </div>
  </section>;
}
