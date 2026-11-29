import { LoaderCircle } from "lucide-react";

export default function PageLoading() {
  return <section aria-busy="true" aria-label="Loading page" className="min-h-[60svh] space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
    <p role="status" className="flex items-center gap-2 text-sm font-medium text-violet-700 dark:text-violet-300"><LoaderCircle aria-hidden="true" className="size-5 motion-safe:animate-spin" />Opening your workspace…</p>
    <div aria-hidden="true" className="space-y-3 motion-safe:animate-pulse"><div className="h-7 w-2/3 rounded-lg bg-slate-100 dark:bg-slate-800" /><div className="h-4 w-1/2 rounded bg-slate-100 dark:bg-slate-800" /><div className="grid gap-3 sm:grid-cols-2"><div className="h-48 rounded-xl bg-slate-50 dark:bg-slate-950" /><div className="h-48 rounded-xl bg-slate-50 dark:bg-slate-950" /></div></div>
  </section>;
}
