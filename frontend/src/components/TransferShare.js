"use client";

import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Check, Copy, Download, Share2 } from "lucide-react";
import { socialShareLinks, transferShareUrl } from "@/lib/sharing";

export default function TransferShare({ token }) {
  const [url, setUrl] = useState("");
  const [nativeSharing, setNativeSharing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState("");
  const qr = useRef(null);
  const input = useRef(null);

  useEffect(() => {
    const link = transferShareUrl(window.location.origin, token);
    setUrl(link);
    setCopied(false);
    setMessage("");
    try {
      setNativeSharing(
        typeof navigator.share === "function" &&
          (!navigator.canShare || navigator.canShare({ url: link })),
      );
    } catch {
      setNativeSharing(false);
    }
  }, [token]);

  async function copyLink() {
    setMessage("");
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setMessage("Transfer link copied.");
    } catch {
      input.current?.focus();
      input.current?.select();
      setMessage(
        "Select and copy the link above. Automatic clipboard access is unavailable.",
      );
    }
  }

  async function share() {
    setMessage("");
    try {
      await navigator.share({
        title: "MaFolder file transfer",
        text: "Open this transfer to preview and download files.",
        url,
      });
    } catch (error) {
      if (error.name !== "AbortError")
        setMessage(
          "The share menu could not open. Use copy link or a sharing button instead.",
        );
    }
  }

  function downloadQr() {
    if (!qr.current) return;
    const svg = new XMLSerializer().serializeToString(qr.current);
    const objectUrl = URL.createObjectURL(
      new Blob([svg], { type: "image/svg+xml;charset=utf-8" }),
    );
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = "mafolder-transfer-qr.svg";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }

  const local =
    url && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);

  return (
    <section
      aria-labelledby="transfer-sharing-title"
      className="mt-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
    >
      <h2
        id="transfer-sharing-title"
        className="mb-3 flex items-center gap-2 text-base font-semibold"
      >
        <Share2 size={18} className="text-violet-600 dark:text-violet-400" />
        Share this transfer
      </h2>
      {url ? (
        <div className="flex flex-col gap-4 sm:flex-row">
          <div className="hidden shrink-0 flex-col items-center gap-2 self-start sm:flex">
            <div className="rounded-lg border border-slate-200 bg-white p-2">
              <QRCodeSVG
                ref={qr}
                value={url}
                size={160}
                level="M"
                marginSize={4}
                bgColor="#ffffff"
                fgColor="#0f172a"
                role="img"
                aria-label="QR code for this transfer"
                title="Scan to open this transfer"
                className="size-40"
              />
            </div>
            <button
              type="button"
              onClick={downloadQr}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-violet-600 hover:bg-violet-50 dark:text-violet-400 dark:hover:bg-violet-950/50"
            >
              <Download size={14} />
              Download QR code
            </button>
          </div>
          <div className="min-w-0 flex-1 space-y-3">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Scan the QR code or share the link. Passwords, expiration, and
              download limits still apply.
            </p>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">
                Transfer link
              </span>
              <input
                ref={input}
                value={url}
                readOnly
                onFocus={(event) => event.target.select()}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 focus:outline-2 focus:outline-violet-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={copyLink}
                className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-700"
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}{" "}
                {copied ? "Copied" : "Copy link"}
              </button>
              {nativeSharing && (
                <button
                  type="button"
                  onClick={share}
                  className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  <Share2 size={16} />
                  More sharing options
                </button>
              )}
            </div>
            <nav
              aria-label="Share on social media"
              className="flex flex-wrap gap-2"
            >
              {socialShareLinks(url).map((target) => (
                <a
                  key={target.name}
                  href={target.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Share on ${target.name}`}
                  className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:border-violet-300 hover:text-violet-700 dark:border-slate-700 dark:text-slate-300 dark:hover:border-violet-600 dark:hover:text-violet-300"
                >
                  {target.name}
                </a>
              ))}
            </nav>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Only share with people you want to have access. Sharing the link
              or QR code does not use a download.
            </p>
            {local && (
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                This is a local link. To open it on another device, the site
                needs a reachable address.
              </p>
            )}
            {message && (
              <p
                role="status"
                className="text-sm text-violet-700 dark:text-violet-300"
              >
                {message}
              </p>
            )}
          </div>
        </div>
      ) : (
        <p role="status" className="text-sm text-slate-500 dark:text-slate-400">
          Preparing sharing options…
        </p>
      )}
    </section>
  );
}
