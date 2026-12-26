import Link from "next/link";
export default function PublicInfoPage({ title, eyebrow = "MAFOLDER", intro, children, updated = false }) {
  return (
    <article className="mx-auto max-w-4xl space-y-4">
      <nav aria-label="Breadcrumb" className="flex gap-2 text-sm text-slate-500 dark:text-slate-400">
        <Link href="/" className="hover:underline">Home</Link><span aria-hidden="true">/</span><span>{title}</span>
      </nav>
      <header className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <p className="mb-2 text-xs font-semibold tracking-widest text-violet-600 dark:text-violet-400">{eyebrow}</p>
        <h1 className="text-2xl font-bold tracking-tight md:text-3xl">{title}</h1>
        <p className="mt-2 text-base leading-relaxed text-slate-600 dark:text-slate-300">{intro}</p>
        {updated && <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Last updated: {typeof updated === "string" ? updated : "November 28, 2026"}</p>}
      </header>
      <div className="space-y-4 text-base leading-relaxed [&_section]:rounded-xl [&_section]:border [&_section]:border-slate-200 [&_section]:bg-white [&_section]:p-4 dark:[&_section]:border-slate-800 dark:[&_section]:bg-slate-900 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:font-semibold [&_p]:text-slate-600 dark:[&_p]:text-slate-300 [&_p+p]:mt-3 [&_a]:text-violet-700 [&_a]:underline [&_a]:underline-offset-2 dark:[&_a]:text-violet-300 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
        {children}
      </div>
      <nav aria-label="Related information" className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-violet-700 dark:text-violet-300 [&_a]:hover:underline">
        <Link href="/about">About us</Link><Link href="/contact">Contact us</Link><Link href="/privacy">Privacy Policy</Link><Link href="/terms">Terms of Service</Link><Link href="/abuse">Abuse &amp; DMCA</Link>
      </nav>
    </article>
  );
}
