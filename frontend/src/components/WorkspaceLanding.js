import Link from "next/link";
import { LayoutDashboard, HardDrive, History, UserRound, KeyRound, Bell, UploadCloud, LogIn, ArrowRight, Smartphone, SlidersHorizontal } from "lucide-react";
import StructuredData from "@/components/StructuredData";
import { site } from "@/lib/seo";

const icons = { overview: LayoutDashboard, storage: HardDrive, activity: History, profile: UserRound, password: KeyRound, notifications: Bell };

export default function WorkspaceLanding({ content }) {
  const url = `${site.url}${content.path}`;
  const HeroIcon = content.path === "/settings" ? SlidersHorizontal : LayoutDashboard;
  return <article className="mx-auto max-w-4xl space-y-4">
    <StructuredData data={{ "@context": "https://schema.org", "@graph": [
      { "@type": "WebPage", "@id": `${url}#webpage`, url, name: `${content.title} | MaFolder`, description: content.description, inLanguage: "en", isPartOf: { "@id": `${site.url}/#website` }, breadcrumb: { "@id": `${url}#breadcrumb` } },
      { "@type": "BreadcrumbList", "@id": `${url}#breadcrumb`, itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: site.url },
        { "@type": "ListItem", position: 2, name: content.label, item: url },
      ] },
    ] }} />
    <nav aria-label="Breadcrumb" className="flex gap-2 text-xs text-slate-500 dark:text-slate-400"><Link href="/" className="hover:underline">Home</Link><span aria-hidden="true">/</span><span aria-current="page">{content.label}</span></nav>
    <header className="rounded-2xl border border-violet-100 bg-white p-4 shadow-sm dark:border-violet-950 dark:bg-slate-900">
      <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-violet-600 dark:text-violet-400"><span className="rounded-lg bg-violet-50 p-2 dark:bg-violet-950/50"><HeroIcon size={20} aria-hidden="true" /></span>{content.eyebrow}</div>
      <h1 className="max-w-2xl text-2xl font-bold leading-tight tracking-tight md:text-3xl">{content.headline}</h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">{content.intro}</p>
      <div className="mt-4 flex flex-wrap gap-2"><Link href="/login" className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-violet-700 sm:text-sm"><LogIn size={16} aria-hidden="true" />{content.loginLabel}</Link><Link href="/#create-transfer" className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 sm:text-sm dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"><UploadCloud size={16} aria-hidden="true" />Send files as a guest</Link></div>
      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{content.accountNote}{" "}<Link href="/register" className="font-medium text-violet-600 hover:underline dark:text-violet-400">Create an account<ArrowRight size={12} aria-hidden="true" className="ml-1 inline-block" /></Link></p>
    </header>
    <section aria-label={`${content.label} features`} className="grid gap-3 sm:grid-cols-3">{content.features.map(({ icon, title, text }) => {
      const Icon = icons[icon];
      return <div key={title} className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"><Icon size={19} aria-hidden="true" className="mb-2 text-violet-600 dark:text-violet-400" /><h2 className="text-sm font-semibold">{title}</h2><p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{text}</p></div>;
    })}</section>
    <section aria-labelledby="workspace-steps" className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><div className="flex flex-wrap items-center justify-between gap-2"><h2 id="workspace-steps" className="text-base font-semibold">{content.stepsTitle}</h2><Link href="/how-it-works" className="inline-flex items-center gap-1 text-xs font-medium text-violet-600 hover:underline dark:text-violet-400">Sharing guide<ArrowRight size={14} aria-hidden="true" /></Link></div><ol className="mt-3 grid gap-3 text-sm sm:grid-cols-3">{content.steps.map(([title, text], index) => <li key={title} className="flex items-start gap-2"><span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-violet-50 text-xs font-semibold text-violet-700 dark:bg-violet-950 dark:text-violet-300">{index + 1}</span><div><h3 className="text-sm font-medium">{title}</h3><p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{text}</p></div></li>)}</ol></section>
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400"><Link href="/phone-to-pc" className="inline-flex min-h-9 items-center gap-2 font-medium text-violet-600 hover:underline dark:text-violet-400"><Smartphone size={16} aria-hidden="true" />Send files from phone to PC<ArrowRight size={14} aria-hidden="true" /></Link><div className="flex flex-wrap gap-3"><Link href="/privacy" className="hover:underline">Privacy Policy</Link><Link href="/contact" className="hover:underline">Contact support</Link></div></div>
  </article>;
}
