"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { CheckCircle2, FileText, RotateCcw } from "lucide-react";
import { bytes } from "@/lib/api";

export default function UploadProgress({ uppy }) {
  const subscribe = useCallback(
    (listener) => {
      uppy.on("state-update", listener);
      return () => uppy.off("state-update", listener);
    },
    [uppy],
  );
  const snapshot = useCallback(() => uppy.getState(), [uppy]);
  const state = useSyncExternalStore(subscribe, snapshot, snapshot);
  const files = Object.values(state.files);
  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
  const sentBytes = files.reduce((sum, file) => sum + (file.progress.bytesUploaded || 0), 0);
  const percentageTotal = totalBytes ? Math.min(100, Math.round(sentBytes / totalBytes * 100)) : 0;
  const [now, setNow] = useState(Date.now());
  const active = files.some(
    (file) =>
      file.progress.uploadStarted &&
      !file.progress.uploadComplete &&
      !file.isPaused &&
      !file.error,
  );

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);

  return (
    <div
      className="mt-3 divide-y divide-slate-200 dark:divide-slate-800"
      aria-label="Upload progress"
    >
      <div className="mb-2 rounded-xl bg-violet-50 p-3 dark:bg-violet-950/40"><div className="flex items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-300">Transfer progress</p><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{files.filter((file) => file.progress.uploadComplete).length} of {files.length} files uploaded</p></div><strong className="text-3xl font-bold tabular-nums tracking-tight text-violet-700 dark:text-violet-300 sm:text-2xl">{percentageTotal}%</strong></div><progress aria-label="Overall upload progress" max={100} value={percentageTotal} className="mt-3 block h-3 w-full overflow-hidden rounded-full accent-violet-600 dark:accent-violet-400" /><p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{bytes(sentBytes)} of {bytes(totalBytes)}</p></div>
      {files.map((file) => {
        const progress = file.progress;
        const uploaded = progress.bytesUploaded || 0;
        const elapsed = Math.max(
          1,
          (now - (progress.uploadStarted || now)) / 1000,
        );
        const speed = uploaded / elapsed;
        const seconds = speed
          ? Math.ceil(Math.max(0, file.size - uploaded) / speed)
          : null;
        const percentage = Math.min(100, Math.max(0, progress.percentage || 0));
        return (
          <div key={file.id} className="flex items-start gap-3 py-3">
            <span className="rounded-lg bg-violet-50 p-2 text-violet-600 dark:bg-violet-950/50 dark:text-violet-400">
              <FileText size={18} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2 text-sm">
                <strong className="truncate font-medium">{file.name}</strong>
                <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
                  {percentage}%
                </span>
              </div>
              <progress
                className="my-1.5 block h-1.5 w-full overflow-hidden rounded-full accent-violet-600 dark:accent-violet-400"
                max={100}
                value={percentage}
                aria-label={`${file.name} upload progress`}
              />
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {bytes(uploaded)} / {bytes(file.size)} ·{" "}
                {progress.uploadComplete
                  ? "Uploaded"
                  : file.isPaused
                    ? "Paused"
                    : speed > 0
                      ? `${bytes(Math.round(speed))}/s avg · ${seconds < 60 ? `${seconds}s` : `${Math.ceil(seconds / 60)} min`} remaining`
                      : "Preparing upload…"}
              </p>
              {file.error && (
                <p
                  role="alert"
                  className="mt-1 text-xs text-rose-700 dark:text-rose-300"
                >
                  {file.error}
                </p>
              )}
            </div>
            {progress.uploadComplete ? (
              <CheckCircle2
                size={18}
                className="mt-1 shrink-0 text-emerald-600 dark:text-emerald-400"
              />
            ) : file.error ? (
              <button
                type="button"
                onClick={() => uppy.retryUpload(file.id)}
                aria-label={`Retry ${file.name}`}
                className="rounded-lg p-2 text-violet-600 hover:bg-violet-50 dark:text-violet-400 dark:hover:bg-violet-950/50"
              >
                <RotateCcw size={17} />
              </button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
