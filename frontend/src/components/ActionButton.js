import { LoaderCircle } from "lucide-react";

const variants = {
  primary: "border-transparent bg-violet-600 text-white shadow-sm hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-600",
  secondary: "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800",
  danger: "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950",
};

export default function ActionButton({ icon: Icon, busy = false, variant = "secondary", className = "", children, disabled, type = "button", ...props }) {
  return <button type={type} disabled={disabled || busy} aria-busy={busy || undefined} className={`inline-flex min-h-9 min-w-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm ${variants[variant]} ${className}`} {...props}>
    {busy ? <LoaderCircle aria-hidden="true" className="size-4 shrink-0 motion-safe:animate-spin" /> : Icon && <Icon aria-hidden="true" className="size-4 shrink-0" />}
    <span>{children}</span>
  </button>;
}
