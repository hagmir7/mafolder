"use client";

import { useState, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import Uppy from "@uppy/core";
import AwsS3 from "@uppy/aws-s3";
import UploadProgress from "@/components/UploadProgress";
import TransferShare from "@/components/TransferShare";
import PhoneDelivery from "@/components/PhoneDelivery";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Link from "next/link";
import {
  UploadCloud,
  FileText,
  SlidersHorizontal,
  ShieldCheck,
  Link2,
  Clock,
  CheckCircle2,
  FolderOpen,
  Lock,
  Plus,
  Trash2,
  Smartphone,
  Pause, Play, RotateCcw, X, LoaderCircle, ArrowUpRight,
} from "lucide-react";
import { api, bytes } from "@/lib/api";
import { relativePath, droppedFolderFiles, folderHandleFiles } from "@/lib/folders";
import { fingerprint } from "@/lib/fingerprint";
import { en } from "@/lib/strings";
const schema = z.object({
  title: z.string().trim().max(100, "Use 100 characters or fewer."),
  message: z.string().max(3000),
  password: z
    .string()
    .refine((x) => !x || x.length >= 8, "Use at least 8 characters."),
  days: z.coerce.number().min(1).max(30),
  download_limit: z.string(),
  notify: z.boolean(),
});
export default function Upload({ pairing = null, embedded = false, onComplete, beforeCreate, onBusyChange, submitLabel, folderMode = false }) {
  const ReadyHeading = embedded ? "h2" : "h1";
  const [files, setFiles] = useState([]),
    [error, setErrorMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [session, setSession] = useState(null),
    [saved, setSaved] = useState(null),
    [uppy, setUppy] = useState(null),
    [success, setSuccess] = useState(null);
  const [showDetails, setShowDetails] = useState(false);
  const [selectionVersion, setSelectionVersion] = useState(0);
  const [errorRequest, setErrorRequest] = useState(0);
  const selectionArea = useRef(null);
  const filesPanel = useRef(null);
  const errorArea = useRef(null);
  function setError(message) {
    setErrorMessage(message);
    if (message) setErrorRequest(request => request + 1);
  }
  useEffect(() => {
    if (!selectionVersion || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animations = [
      filesPanel.current?.animate?.([{ transform: "translateY(4px)", opacity: 0.7 }, { transform: "translateY(0)", opacity: 1 }], { duration: 280, easing: "ease-out" }),
      selectionArea.current?.animate?.([{ transform: "scale(0.97)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }], { duration: 360, easing: "ease-out" }),
    ];
    return () => animations.forEach(animation => animation?.cancel());
  }, [selectionVersion]);
  const input = useRef();
  const zipInput = useRef();
  const [readingFolder, setReadingFolder] = useState(false);
  const sessionRef = useRef();
  const activeUppy = useRef();
  const progressArea = useRef();
  useEffect(() => {
    if ((!busy && !success) || !window.matchMedia("(max-width: 1023px)").matches) return;
    const frame = requestAnimationFrame(() => {
      progressArea.current?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
        block: "start",
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [busy, success]);
  const caps = useQuery({
    queryKey: ["capabilities"],
    queryFn: () => api("capabilities"),
  });
  const {
    register,
    handleSubmit,
    formState: { errors },
    setValue,
  } = useForm({
    resolver: zodResolver(schema),
    shouldFocusError: false,
    defaultValues: {
      title: "",
      message: "",
      password: "",
      days: 1,
      download_limit: "",
      notify: true,
    },
  });
  const invalidField = Object.entries(errors)[0];
  const errorMessage = error || (caps.error ? "Cannot connect to the API. Check that the backend is running." : invalidField ? `Check your ${invalidField[0].replaceAll("_", " ")}: ${invalidField[1].message || "Please review this value."}` : "");
  useEffect(() => {
    if (!errorMessage) return;
    const frame = requestAnimationFrame(() => {
      errorArea.current?.focus({ preventScroll: true });
      errorArea.current?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    });
    return () => cancelAnimationFrame(frame);
  }, [errorMessage, errorRequest]);
  useEffect(() => {
    try {
      setSaved(JSON.parse(localStorage.getItem("parcel-upload") || "null"));
    } catch {}
    return () => {
      const u = activeUppy.current;
      if (!u) return;
      u.pauseAll();
      const s3 = u.getPlugin("AwsS3Multipart");
      for (const f of u.getFiles())
        s3?.resetUploaderReferences(f.id, {
          abort: false,
        });
      u.destroy();
    };
  }, []);
  useEffect(() => {
    if (caps.data) setValue("days", caps.data.default_days);
  }, [caps.data, setValue]);
  useEffect(() => {
    onComplete?.(success);
  }, [success, onComplete]);
  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);
  useEffect(() => {
    function paste(event) {
      if (busy || session || success || readingFolder || !caps.data) return;
      const target = event.target;
      if (target instanceof Element && target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]')) return;
      const clipboard = event.clipboardData;
      if (!clipboard || !clipboard.files?.length && !Array.from(clipboard.items || []).some(item => item.kind === "file")) return;
      event.preventDefault();
      if (folderMode) readFolder(() => droppedFolderFiles(clipboard, caps.data.max_files), true);
      else {
        const pasted = Array.from(clipboard.files);
        if (pasted.length) select(pasted);
        else setError("Your browser cannot paste this item. Use Browse files, or share a folder from the Share folder page.");
      }
    }
    document.addEventListener("paste", paste);
    return () => document.removeEventListener("paste", paste);
  }, [busy, session, success, readingFolder, caps.data, files, folderMode]);
  async function readFolder(read, fromClipboard = false, consume = select) {
    if (busy || session || success || readingFolder || !caps.data) return;
    setError("");
    setReadingFolder(true);
    try {
      const selected = await read();
      if (fromClipboard && !selected.length) {
        setError("Your browser cannot paste this folder. Drag it here, use Browse folder, or upload a ZIP instead.");
        return;
      }
      await consume(selected);
    } catch (error) {
      if (error.name !== "AbortError") setError(error.message || "Could not read this folder. Try Browse folder or upload a ZIP.");
    } finally {
      setReadingFolder(false);
    }
  }
  function browse() {
    if (!folderMode || typeof window.showDirectoryPicker !== "function") {
      input.current.click();
      return;
    }
    // Call synchronously from the click so transient user activation is retained.
    readFolder(async () => {
      const handle = await window.showDirectoryPicker({ mode: "read" });
      return folderHandleFiles(handle, caps.data.max_files);
    });
  }
  async function select(list) {
    setError("");
    const newFiles = Array.from(list);
    if (!newFiles.length) { setError("This folder has no files. Empty folders cannot be shared."); return; }
    if (newFiles.some(file => file.size === 0)) { setError("Empty files cannot be uploaded. Remove them or upload your folder as a ZIP."); return; }
    if (!caps.data) { setError("Wait for the upload limits to load, then try again."); return; }
    if (busy || session || success) return;
    const combined = folderMode ? [...new Map([...files, ...newFiles].map(file => [relativePath(file) || file.name, file])).values()] : [...files, ...newFiles];
    if (combined.length > (caps.data?.max_files || 20)) {
      setError("Too many files.");
      return;
    }
    if (combined.some((f) => f.size > (caps.data?.max_file_bytes || 0))) {
      setError(
        `Each file must be at most ${bytes(caps.data.max_file_bytes)}.`,
      );
      return;
    }
    if (
      combined.reduce((n, f) => n + f.size, 0) > (caps.data?.max_bytes || 0)
    ) {
      setError("The selected files exceed your transfer limit.");
      return;
    }
    setFiles(combined);
    setSelectionVersion(version => version + 1);
  }
  async function buildUploader(current, selected) {
    sessionRef.current = current;
    const fileMap = new Map(selected.map((f, i) => [f, current.data.files[i]]));
    const call = (f, action, body = {}) =>
      api(`transfers/${current.data.id}/files/${f.meta.serverId}/${action}`, {
        method: "POST",
        management: current.management_token,
        body,
      });
    const uploader = new Uppy({
      autoProceed: false,
      restrictions: {
        maxNumberOfFiles: current.data.files.length,
      },
      onBeforeFileAdded: (file) => (file.meta.serverId ? { ...file, id: file.meta.serverId } : false),
    });
    uploader.use(AwsS3, {
      limit: 6,
      retryDelays: [
        0,
        1000 + Math.random() * 500,
        3000 + Math.random() * 1000,
        9000 + Math.random() * 2000,
      ],
      allowedMetaFields: false,
      shouldUseMultipart: (f) => f.size >= caps.data.multipart_threshold,
      getChunkSize: () => caps.data.chunk_bytes,
      getUploadParameters: (f) => call(f, "init"),
      createMultipartUpload: async (f) => {
        const s = await call(f, "init");
        if (s.complete)
          return {
            uploadId: "complete",
            key: f.meta.serverId,
          };
        return s;
      },
      signPart: (f, { partNumber }) =>
        call(f, "sign", {
          partNumber,
        }),
      listParts: (f) => call(f, "parts"),
      completeMultipartUpload: async (f) => {
        await call(f, "complete");
        return {
          location: "",
        };
      },
      abortMultipartUpload: async (f) => {
        await call(f, "abort");
      },
    });
    uploader.on("upload-success", async (f) => {
      try {
        await call(f, "complete");
      } catch (e) {
        setError(e.message);
      }
    });
    uploader.on("complete", async (result) => {
      if (result.failed.length) return;
      try {
        for (const f of uploader.getFiles()) await call(f, "complete");
        await api(`transfers/${current.data.id}/finalize`, {
          method: "POST",
          management: current.management_token,
        });
        localStorage.removeItem("parcel-upload");
        setSuccess(current);
        setSaved(null);
      } catch (e) {
        setError(e.message);
      }
    });
    uploader.on("upload-error", (_f, e) => setError(e.message));
    for (const f of selected) {
      const server = fileMap.get(f);
      if (server.state === "uploaded") continue;
      const fid = uploader.addFile({
        name: f.name,
        type: f.type,
        data: f,
        meta: {
          serverId: server.id,
          relativePath: relativePath(f) || undefined,
        },
      });
      if (f.size >= caps.data.multipart_threshold) {
        const state = await call(uploader.getFile(fid), "init");
        uploader.setFileState(fid, {
          s3Multipart: {
            uploadId: state.uploadId,
            key: state.key,
          },
        });
      }
    }
    if (uploader.getFiles().length === 0) {
      await api(`transfers/${current.data.id}/finalize`, {
        method: "POST",
        management: current.management_token,
      });
      localStorage.removeItem("parcel-upload");
      setSuccess(current);
    }
    activeUppy.current = uploader;
    setUppy(uploader);
    setSession(current);
    return uploader;
  }
  async function create(values) {
    setError("");
    if (readingFolder) { setError("Wait for the folder to finish loading before creating your transfer."); return; }
    if (!files.length) {
      setError("Choose at least one file.");
      return;
    }
    if (!caps.data) {
      setError("Upload limits could not be loaded.");
      return;
    }
    if (beforeCreate?.() === false) return;
    setBusy(true);
    try {
      const identities = await Promise.all(files.map(fingerprint));
      const current = await api("transfers", {
        method: "POST",
        body: {
          ...values,
          password: values.password || null,
          download_limit: values.download_limit
            ? Number(values.download_limit)
            : null,
          files: files.map((f) => ({
            name: f.name,
            ...(relativePath(f) ? { relative_path: relativePath(f) } : {}),
            size: f.size,
          })),
        },
      });
      const metadata = {
        ...current,
        identities,
        folder_upload: files.some(file => !!relativePath(file)),
      };
      localStorage.setItem("parcel-upload", JSON.stringify(metadata));
      const guests = JSON.parse(localStorage.getItem("parcel-guests") || "[]");
      if (current.management_token)
        localStorage.setItem(
          "parcel-guests",
          JSON.stringify([
            ...guests,
            {
              id: current.data.id,
              title: current.data.title,
              key: current.management_token,
            },
          ]),
        );
      const uploader = await buildUploader(metadata, files);
      await uploader.upload();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function resume(list) {
    setError("");
    if (beforeCreate?.() === false) return;
    setBusy(true);
    try {
      const selected = Array.from(list);
      const identities = await Promise.all(selected.map(fingerprint));
      const ordered = saved.identities.map(
        (id) => selected[identities.indexOf(id)],
      );
      if (
        ordered.some((f) => !f) ||
        selected.length !== saved.identities.length
      )
        throw new Error(
          "Reselect every original file, with matching name, size, modification time and sampled contents.",
        );
      const current = await api(`transfers/${saved.data.id}`, {
        management: saved.management_token,
      });
      if (current.data.state !== "uploading")
        throw new Error(
          `Transfer is ${current.data.state}. Open its management page.`,
        );
      const uploader = await buildUploader(
        {
          ...saved,
          data: current.data,
        },
        ordered,
      );
      if (uploader.getFiles().length) await uploader.upload();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function cancel() {
    if (!session) return;
    try {
      activeUppy.current?.cancelAll();
      await api(`transfers/${session.data.id}`, {
        method: "DELETE",
        management: session.management_token,
      });
      localStorage.removeItem("parcel-upload");
      activeUppy.current?.destroy();
      setUppy(null);
      setSession(null);
      setFiles([]);
      setSaved(null);
    } catch (e) {
      setError(e.message);
    }
  }
  if (success && embedded && onComplete) {
    return <div ref={progressArea} role="status" className="flex scroll-mt-20 items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 text-sm dark:border-slate-800 dark:bg-slate-900"><CheckCircle2 size={19} className="shrink-0 text-violet-500" aria-hidden="true" /><span>Files uploaded. Your email will send when the transfer is ready.</span></div>;
  }
  if (success)
    return (
      <div ref={progressArea} className="scroll-mt-20 rounded-xl p-4 border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 text-center [&>svg]:mx-auto [&>svg]:mb-3 [&>svg]:text-violet-500 [&>input]:my-3">
        <CheckCircle2 size={52} />
        <ReadyHeading className="mb-2 text-2xl leading-tight font-bold tracking-tight md:text-3xl">
          {pairing ? "Your files are uploaded" : "Ready to share a little something?"}
        </ReadyHeading>
        <p className="mb-4 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
          Your link is ready. Files become downloadable after upload preparation finishes.
        </p>
        {pairing && <PhoneDelivery pairing={pairing} transfer={success} />}
        <div className="text-left">
          <TransferShare token={success.data.token} />
        </div>
        <div className="my-3 flex flex-wrap items-center gap-2 justify-center">
          <Link
            className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            href={`/manage/${success.data.id}`}
          >
            <SlidersHorizontal size={16} aria-hidden="true" />Manage transfer
          </Link>
          <Link
            className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            href={`/t/${success.data.token}`}
          >
            <ArrowUpRight size={16} aria-hidden="true" />Open transfer
          </Link>
        </div>
        {success.management_token && (
          <div className="my-3 rounded-lg p-3 text-sm leading-relaxed wrap-anywhere bg-violet-50 dark:bg-violet-950/50">
            <strong>{en.management}</strong>
            <p className="font-mono">{success.management_token}</p>
            <small>Stored in this browser. Keep a separate secure copy.</small>
          </div>
        )}
      </div>
    );
  return (
    <>
      {!embedded && <div className={`${busy || session ? "hidden lg:flex" : "flex"} mb-4 flex-wrap items-end justify-between gap-3 [&>div>p]:mb-0`}>
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-widest uppercase text-violet-600 dark:text-violet-400">
            <span>✦</span> A LITTLE SPACE FOR BIG IDEAS
          </div>
          <h1 className="mb-2 text-2xl leading-tight font-bold tracking-tight md:text-3xl">
            {folderMode ? "Share Folders Online for Free" : pairing ? "Send files to your PC" : en.tagline}
          </h1>
          <p className="mb-4 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            {folderMode ? "Upload an entire folder, keep its structure in a ZIP download, and share one private link. Add a password and expiration date for more control." : pairing ? "Choose files from your phone. They will appear on your connected PC after upload." : "Upload multiple files, share a private link, and control access with passwords and expiration dates."}
          </p>
        </div>
        {caps.data && (
          <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 text-slate-500 dark:text-slate-400">
            <ShieldCheck size={14} /> Up to {bytes(caps.data.max_bytes)} per
            transfer
          </span>
        )}
      </div>}
      {!embedded && !pairing && !folderMode && !session && !busy && <Link href="/phone-to-pc" className="mb-4 flex items-center gap-3 rounded-xl border border-violet-200 bg-violet-50 p-3 text-violet-900 hover:bg-violet-100 dark:border-violet-900 dark:bg-violet-950/50 dark:text-violet-200 dark:hover:bg-violet-950"><Smartphone size={23} className="shrink-0" /><span><strong className="block text-sm">Phone to PC</strong><span className="text-sm">Show a QR code on your PC, scan it with your phone, and upload files.</span></span></Link>}
      {embedded && <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="text-base font-semibold">Upload your files</h2>{caps.data && <p className="text-xs text-slate-500 dark:text-slate-400">Up to {bytes(caps.data.max_bytes)} per transfer · {bytes(caps.data.max_file_bytes)} per file</p>}</div>}
      {!embedded && !session && !busy && <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">{folderMode ? <Link href="/" className="font-medium text-violet-600 hover:underline dark:text-violet-400">Sharing individual files? Use Share File</Link> : <Link href="/share-folder" className="font-medium text-violet-600 hover:underline dark:text-violet-400">Need to share a whole folder?</Link>}</p>}
      {errorMessage && <div ref={errorArea} tabIndex={-1} role="alert" className="my-3 scroll-mt-20 rounded-lg bg-rose-50 p-3 text-sm leading-relaxed wrap-anywhere text-rose-800 focus:outline-2 focus:outline-rose-500 dark:bg-rose-950/50 dark:text-rose-200">{errorMessage}</div>}
      {saved && !session && (
        <div className="my-3 rounded-lg p-3 text-sm leading-relaxed wrap-anywhere bg-violet-50 dark:bg-violet-950/50">
          <strong>An unfinished upload is saved.</strong>
          <p>
            Reselect the original files to resume. Your browser does not retain
            access to the file bytes after refresh.
          </p>
          <input
            type="file"
            multiple
            disabled={!caps.data || busy}
            {...(saved.folder_upload ? { webkitdirectory: "", directory: "" } : {})}
            aria-label="Reselect original files"
            onChange={(e) => resume(e.target.files)}
            onClick={event => {
              if (!saved.folder_upload || typeof window.showDirectoryPicker !== "function") return;
              event.preventDefault();
              readFolder(async () => folderHandleFiles(await window.showDirectoryPicker({ mode: "read" }), caps.data.max_files), false, resume);
            }}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-2 focus:outline-offset-1 focus:outline-violet-500 disabled:opacity-50 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <Link
            className="text-sm font-medium hover:underline text-violet-600 dark:text-violet-400"
            href={`/manage/${saved.data.id}`}
          >
            Manage or delete this transfer
          </Link>
        </div>
      )}
      <form id="create-transfer" className="scroll-mt-20" onSubmit={handleSubmit(create, () => { setErrorMessage(""); setErrorRequest(request => request + 1); setShowDetails(true); })}>
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(280px,1fr)]">
          <section ref={progressArea} aria-label="Transfer upload" className="min-w-0 scroll-mt-20">
            {busy && <p role="status" className="mb-3 flex items-start gap-2 rounded-lg bg-violet-50 p-3 text-sm text-violet-800 dark:bg-violet-950/50 dark:text-violet-200"><LoaderCircle aria-hidden="true" className="mt-0.5 size-5 shrink-0 motion-safe:animate-spin" />{session ? "Uploading your files. Keep this tab open until your link is ready." : "Preparing your transfer. Your upload progress will appear here."}</p>}
            <div ref={filesPanel} className={`rounded-xl p-4 border bg-white dark:bg-slate-900 ${busy || session ? "min-h-[55svh] border-violet-200 shadow-sm lg:min-h-0 dark:border-violet-900" : "border-slate-200 dark:border-slate-800"}`}>
              <div className="mb-3 flex items-center justify-between gap-2 [&>h2]:mb-0 [&>h2]:text-sm">
                <h2 className="mb-2 text-base font-semibold tracking-tight">
                  <span className="mr-2 inline-flex rounded-lg p-1.5 align-middle bg-violet-50 dark:bg-violet-950/50 text-violet-600 dark:text-violet-400">
                    <FileText size={17} />
                  </span>
                  Your files
                </h2>
                {files.length > 0 && <span className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {files.length} selected ·{" "}
                  {bytes(files.reduce((n, f) => n + f.size, 0))}
                </span>}
              </div>
              {!session && (
                <div
                  className="flex min-h-48 flex-col items-center justify-center rounded-lg border border-dashed border-violet-300 bg-violet-50/50 p-4 text-center transition-colors hover:border-violet-500 dark:border-violet-800 dark:bg-violet-950/20 [&>h3]:mb-1 [&>p]:mb-3 [&>p]:text-sm [&>p]:text-slate-500 dark:[&>p]:text-slate-400"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (!folderMode) { select(e.dataTransfer.files); return; }
                    readFolder(() => droppedFolderFiles(e.dataTransfer, caps.data.max_files));
                  }}
                >
                  <div className="mb-3 flex size-12 -rotate-6 items-center justify-center rounded-xl bg-white shadow-sm dark:bg-slate-900 text-violet-600 dark:text-violet-400">
                    <UploadCloud size={30} />
                  </div>
                  <h3 className="text-sm font-semibold">
                    {folderMode ? "Drop your folder here" : "Drop your files here"}
                  </h3>
                  <p>{folderMode ? "Subfolders stay together in the ZIP download." : "Big ideas, little details. There is room for both."}</p>
                  <p className="text-xs">{folderMode ? "Copy a folder and press Ctrl+V (Cmd+V on Mac) here, where your browser supports it. You can also drag a folder here." : "Copy files or a screenshot, then press Ctrl+V (Cmd+V on Mac) here to add them."}</p>
                  <button
                    type="button"
                    className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-transparent bg-violet-600 text-white hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-600"
                    disabled={!caps.data || readingFolder}
                    onClick={browse}
                  >
                    <Plus size={16} /><span>{folderMode ? "Browse folder" : "Browse files"}</span>
                  </button>
                  <input
                    hidden
                    ref={input}
                    type="file"
                    multiple
                    onChange={(e) => select(e.target.files)}
                    {...(folderMode ? { webkitdirectory: "", directory: "" } : {})}
                    aria-label={folderMode ? "Choose folder" : "Choose files"}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-2 focus:outline-offset-1 focus:outline-violet-500 disabled:opacity-50 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              )}
              {folderMode && !session && <div className="mt-3 space-y-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {readingFolder && <p role="status">Reading your folder...</p>}
                <p>{caps.data ? `Up to ${caps.data.max_files} files, ${bytes(caps.data.max_bytes)} total, and ${bytes(caps.data.max_file_bytes)} per file.` : "Loading folder upload limits..."} Empty folders are not included; empty files require a ZIP. No folder picker on your device? Upload a ZIP instead.</p>
                <button type="button" disabled={!caps.data || readingFolder} onClick={() => zipInput.current.click()} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-violet-600 hover:bg-violet-50 dark:text-violet-400 dark:hover:bg-violet-950/50"><FolderOpen size={15} aria-hidden="true" /><span>Upload a ZIP instead</span></button>
                <input ref={zipInput} type="file" accept=".zip,application/zip" hidden aria-label="Choose ZIP folder" onChange={event => select(event.target.files)} />
              </div>}
              {!session && files.length > 0 && <div ref={selectionArea} role="status" aria-live="polite" aria-atomic="true" className="mt-3 flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"><CheckCircle2 size={17} aria-hidden="true" className="shrink-0" /><span>{files.length} {files.length === 1 ? "file selected" : "files selected"}. Ready to upload.</span></div>}
              {!session &&
                files.map((f, i) => (
                  <div
                    className="flex items-center gap-3 border-b border-slate-200 py-3 last:border-0 dark:border-slate-800"
                    key={`${f.name}-${i}`}
                  >
                    <span className="flex shrink-0 rounded-lg p-2 bg-violet-50 dark:bg-violet-950/50 text-violet-600 dark:text-violet-400">
                      <FileText size={18} />
                    </span>
                    <div className="min-w-0 flex-1 [&_strong]:block [&_strong]:text-sm [&_strong]:wrap-anywhere [&_small]:text-xs [&_small]:text-slate-500 dark:[&_small]:text-slate-400">
                      <strong>{relativePath(f) || f.name}</strong>
                      <small>{bytes(f.size)}</small>
                    </div>
                    <button
                      type="button"
                      className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400"
                      aria-label={`Remove ${f.name}`}
                      onClick={() => setFiles(files.filter((_, n) => n !== i))}
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                ))}
              {uppy && <UploadProgress uppy={uppy} />}
              <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <Lock size={12} /> Files stay private until you share your link.
              </p>
            </div>
            {session && (
              <div className="my-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  onClick={() => uppy.pauseAll()}
                >
                  <Pause size={16} aria-hidden="true" />Pause uploads
                </button>
                <button
                  type="button"
                  className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  onClick={() => uppy.resumeAll()}
                >
                  <Play size={16} aria-hidden="true" />Resume uploads
                </button>
                <button
                  type="button"
                  className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  onClick={() => uppy.retryAll()}
                >
                  <RotateCcw size={16} aria-hidden="true" />Retry uploads
                </button>
                <button
                  type="button"
                  className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-transparent bg-rose-700 text-white hover:bg-rose-800"
                  onClick={cancel}
                >
                  <X size={16} aria-hidden="true" />Cancel transfer
                </button>
              </div>
            )}
            {(busy || session) && <button type="button" onClick={() => setShowDetails((value) => !value)} className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-violet-700 dark:text-violet-300 lg:hidden" aria-expanded={showDetails} aria-controls="transfer-details"><SlidersHorizontal size={16} aria-hidden="true" />{showDetails ? "Hide transfer settings" : "View transfer settings"}</button>}
            <div className="mt-3 flex items-start gap-2 text-xs leading-relaxed [&>svg]:shrink-0 [&>svg]:text-violet-500 [&_strong]:mb-0.5 [&_strong]:block [&_strong]:text-sm [&_strong]:text-slate-700 dark:[&_strong]:text-slate-200 text-slate-500 dark:text-slate-400">
              <ShieldCheck size={20} />
              <div>
                <strong>Share with care</strong>Files may be unscanned. Share only
                files you have permission to send, and keep your link private.
              </div>
            </div>
          </section>
          <section id="transfer-details" className={`${(busy || session) && !showDetails ? "hidden lg:block" : ""} rounded-xl p-4 border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900`}>
            <div className="mb-3 flex items-center justify-between gap-2 [&>h2]:mb-0 [&>h2]:text-sm">
              <h2 className="mb-2 text-base font-semibold tracking-tight">
                <span className="mr-2 inline-flex rounded-lg p-1.5 align-middle bg-violet-50 dark:bg-violet-950/50 text-violet-600 dark:text-violet-400">
                  <SlidersHorizontal size={17} />
                </span>
                Transfer details
              </h2>
            </div>
            <fieldset disabled={!!session || busy} className="border-0 m-0">
              <label className="mb-3 block [&>span]:mb-1.5 [&>span]:block [&>span]:text-sm [&>span]:font-medium [&>small]:mt-1 [&>small]:block [&>small]:text-xs [&>small]:text-slate-500 dark:[&>small]:text-slate-400">
                <span>
                  Transfer title{" "}
                  <b className="ml-1 font-normal text-slate-500 dark:text-slate-400">
                    optional
                  </b>
                </span>
                <input
                  placeholder={
                    files[0]
                      ? Array.from(files[0].name).slice(0, 100).join("")
                      : "Uses the first file name"
                  }
                  maxLength={100}
                  aria-describedby="transfer-title-help"
                  {...register("title")}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-2 focus:outline-offset-1 focus:outline-violet-500 disabled:opacity-50 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <small id="transfer-title-help">
                  Leave blank to use the first file name. Maximum 100
                  characters.
                </small>
                {errors.title && (
                  <small role="alert">{errors.title.message}</small>
                )}
              </label>
              <label className="mb-3 block [&>span]:mb-1.5 [&>span]:block [&>span]:text-sm [&>span]:font-medium [&>small]:mt-1 [&>small]:block [&>small]:text-xs [&>small]:text-slate-500 dark:[&>small]:text-slate-400">
                <span>
                  Message{" "}
                  <b className="ml-1 font-normal text-slate-500 dark:text-slate-400">
                    optional
                  </b>
                </span>
                <textarea
                  placeholder="Add a little context or a friendly hello…"
                  {...register("message")}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-2 focus:outline-offset-1 focus:outline-violet-500 disabled:opacity-50 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 min-h-16 resize-y"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="mb-3 block [&>span]:mb-1.5 [&>span]:block [&>span]:text-sm [&>span]:font-medium [&>small]:mt-1 [&>small]:block [&>small]:text-xs [&>small]:text-slate-500 dark:[&>small]:text-slate-400">
                  <span>Expires after</span>
                  <select
                    {...register("days")}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-2 focus:outline-offset-1 focus:outline-violet-500 disabled:opacity-50 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 pr-8"
                  >
                    {[1, 3, 7, 14, 30].map((d) => (
                      <option key={d} value={d}>
                        {d} {d === 1 ? "day" : "days"}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="mb-3 block [&>span]:mb-1.5 [&>span]:block [&>span]:text-sm [&>span]:font-medium [&>small]:mt-1 [&>small]:block [&>small]:text-xs [&>small]:text-slate-500 dark:[&>small]:text-slate-400">
                  <span>Download limit</span>
                  <select
                    {...register("download_limit")}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-2 focus:outline-offset-1 focus:outline-violet-500 disabled:opacity-50 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 pr-8"
                  >
                    <option value="">Unlimited</option>
                    {[1, 5, 10, 25, 100].map((n) => (
                      <option value={n} key={n}>
                        {n} downloads
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="mb-3 block [&>span]:mb-1.5 [&>span]:block [&>span]:text-sm [&>span]:font-medium [&>small]:mt-1 [&>small]:block [&>small]:text-xs [&>small]:text-slate-500 dark:[&>small]:text-slate-400">
                <span>
                  Password{" "}
                  <b className="ml-1 font-normal text-slate-500 dark:text-slate-400">
                    optional
                  </b>
                </span>
                <input
                  type="password"
                  autoComplete="new-password"
                  placeholder="Add an extra layer of privacy"
                  {...register("password")}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-2 focus:outline-offset-1 focus:outline-violet-500 disabled:opacity-50 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                {errors.password && (
                  <small role="alert">{errors.password.message}</small>
                )}
              </label>
              <label className="my-3 flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                <input
                  type="checkbox"
                  {...register("notify")}
                  className="size-4 shrink-0 accent-violet-600 dark:accent-violet-400"
                />{" "}
                Email me when a download is authorized{" "}
                <span className="ml-1 font-normal text-slate-500 dark:text-slate-400">
                  (accounts)
                </span>
              </label>
              <button
                className="hidden min-h-10 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-transparent bg-violet-600 text-white hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-600 w-full lg:inline-flex"
                disabled={busy || !!session || !caps.data}
                type="submit"
              >
                <Link2 size={17} />
                <span>{busy ? "Preparing your transfer…" : submitLabel || (pairing ? "Send to PC" : en.upload)}</span>
              </button>
            </fieldset>
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400 text-center mt-3">
              {embedded ? "Your link will be emailed from your verified account." : "No account needed. Just a link to share."}
            </p>
          </section>
        </div>
        {!busy && !session && <div className="sticky bottom-2 z-20 mt-3 rounded-xl border border-violet-100 bg-white/95 p-1.5 shadow-md shadow-slate-900/10 backdrop-blur-sm dark:border-violet-900 dark:bg-slate-900/95 lg:hidden"><button type="submit" aria-label={submitLabel || (pairing ? "Send to PC" : en.upload)} disabled={!caps.data} className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50"><UploadCloud size={18} aria-hidden="true" /><span>{submitLabel || (pairing ? "Send to PC" : en.upload)}</span><span className="ml-auto rounded-md bg-white/15 px-1.5 py-0.5 text-xs">{files.length} {files.length === 1 ? "file" : "files"}</span></button></div>}
      </form>
      {!session && !busy && <section aria-labelledby="quick-guide-title" className="mt-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="quick-guide-title" className="text-base font-semibold">How to use MaFolder</h2>
          <Link href="/how-it-works" className="text-sm font-medium text-violet-600 hover:underline dark:text-violet-400">Read the complete guide</Link>
        </div>
        <ol className="grid gap-3 sm:grid-cols-3">
          {[
            [folderMode ? "Choose your folder" : "Choose your files", folderMode ? "Select a folder or drop it into the upload area. Review the files and current limits." : "Tap Browse files or drag files into the upload area."],
            ["Create your transfer", "Set an expiry and optional password, then watch the upload progress. Keep this tab open until it finishes."],
            [pairing ? "Receive on your PC" : "Share your link", pairing ? "Your connected PC opens the file list automatically. Choose a file to download." : "Copy the link, share its QR code, or send it through your preferred app. Send any password separately."],
          ].map(([title, description], index) => <li key={title} className="flex items-start gap-2">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-violet-50 text-xs font-semibold text-violet-700 dark:bg-violet-950 dark:text-violet-300">{index + 1}</span>
            <div><h3 className="text-sm font-semibold">{title}</h3><p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{description}</p></div>
          </li>)}
        </ol>
      </section>}
      <div className="my-5 grid gap-4 sm:grid-cols-3">
        {[
          [
            Link2,
            "One link. Endless possibilities.",
            "Share with anyone, anywhere. No sign-up for your recipient.",
          ],
          [
            ShieldCheck,
            "Your files, your rules.",
            "Add a password, set an expiry, and stay in control.",
          ],
          [
            Clock,
            "Made for real life.",
            "Pause an upload and pick it up when you’re ready.",
          ],
        ].map(([Icon, title, text]) => (
          <div
            className="flex gap-2 [&>svg]:shrink-0 [&>svg]:text-violet-500 [&_h3]:mb-1 [&_h3]:text-sm [&_p]:text-xs [&_p]:leading-relaxed [&_p]:text-slate-500 dark:[&_p]:text-slate-400"
            key={title}
          >
            <Icon size={21} />
            <div>
              <h3 className="text-sm font-semibold">{title}</h3>
              <p>{text}</p>
            </div>
          </div>
        ))}
      </div>
      <section className="mt-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="mb-2 text-base font-semibold tracking-tight">
            Your next great delivery
          </h2>
          <Link
            href="/manage"
            className="text-sm font-medium hover:underline text-violet-600 dark:text-violet-400"
          >
            Manage guest transfers
          </Link>
        </div>
        <div className="rounded-xl p-4 text-center border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 [&>svg]:mx-auto [&>svg]:mb-2 [&>svg]:text-violet-400 [&>p]:my-1 [&>p]:text-sm [&>p]:text-slate-500 dark:[&>p]:text-slate-400">
          <FolderOpen size={28} />
          <h3 className="text-sm font-semibold">
            Less friction. More sharing.
          </h3>
          <p>
            Your transfers and files are always a click away in your workspace.
          </p>
        </div>
      </section>
    </>
  );
}
