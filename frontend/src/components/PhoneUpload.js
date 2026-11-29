"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { api } from "@/lib/api";
import { Send } from "lucide-react";
import Upload from "@/components/Upload";
import PhoneDelivery from "@/components/PhoneDelivery";

export default function PhoneUpload({ id }) {
  const [token, setToken] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [recent, setRecent] = useState([]);
  const [existing, setExisting] = useState(null);
  useEffect(() => {
    try {
      const key = `mafolder-phone-session:${id}`;
      const value = new URLSearchParams(location.hash.slice(1)).get("token") || sessionStorage.getItem(key);
      if (value && /^[A-Za-z0-9_-]{32}$/.test(value)) {
        setToken(value);
        sessionStorage.setItem(key, value);
        history.replaceState(null, "", location.pathname + location.search);
      }
      const guests = JSON.parse(localStorage.getItem("parcel-guests") || "[]");
      setRecent(Array.isArray(guests) ? guests.filter((item) => item?.id && item?.key).slice(-5).reverse() : []);
    } catch {}
    setLoaded(true);
  }, [id]);
  const connection = useQuery({ queryKey: ["phone-upload", id, token], queryFn: () => api(`device-sessions/${id}/upload`, { headers: { "X-Pairing-Token": token } }), enabled: !!token, retry: false });
  if (!loaded || (token && connection.isPending)) return <p role="status">Connecting to your PC…</p>;
  if (!token || connection.error || !["waiting", "delivered"].includes(connection.data?.state)) return <section className="mx-auto max-w-xl space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><h1 className="text-2xl font-bold">This phone-to-PC connection is unavailable.</h1><p className="text-sm text-slate-600 dark:text-slate-300">Open Phone to PC on your computer, create a new QR code, and scan it with your phone camera.</p><Link href="/" className="text-sm font-medium text-violet-700 underline dark:text-violet-300">Open the regular uploader</Link></section>;
  if (connection.data?.state === "delivered") return <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><h1 className="text-2xl font-bold">Files have already been sent to this PC.</h1><p className="mt-2 text-sm">Create a new QR code on the PC to send another transfer.</p><Link href="/manage" className="mt-3 inline-block text-sm text-violet-700 underline dark:text-violet-300">Open your guest transfers</Link></section>;
  const pairing = { id, token };
  return <><div className="mb-3 rounded-lg bg-violet-50 p-3 text-sm text-violet-900 dark:bg-violet-950/50 dark:text-violet-200">Connected to your PC. Keep its receiving page open while you upload.</div>
    {existing ? <><PhoneDelivery pairing={pairing} transfer={{ data: { id: existing.id }, management_token: existing.key }} /><Link href={`/manage/${existing.id}`} className="text-sm text-violet-700 underline dark:text-violet-300">Manage this transfer</Link></>
      : <>{recent.length > 0 && <details className="mb-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"><summary className="cursor-pointer text-sm font-semibold">Already uploaded? Send an existing guest transfer</summary><ul className="mt-2 space-y-2">{recent.map((item) => <li key={item.id}><button type="button" onClick={() => setExisting(item)} className="inline-flex w-full items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-left text-sm hover:bg-violet-50 dark:bg-slate-950 dark:hover:bg-violet-950/50"><Send size={16} aria-hidden="true" className="shrink-0" />Send {item.title || "this transfer"}</button></li>)}</ul></details>}<Upload pairing={pairing} /></>}
  </>;
}
