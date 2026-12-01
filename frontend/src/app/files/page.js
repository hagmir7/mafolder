import Link from "next/link";
import { UploadCloud, LogIn, FolderOpen, Link2, Clock, Smartphone, ArrowRight } from "lucide-react";
import WorkspaceAccess from "@/components/WorkspaceAccess";
import StructuredData from "@/components/StructuredData";
import { publicMetadata, site } from "@/lib/seo";

const title = "Online File Sharing & Transfer Management";
const description = "Share files online and manage your transfers with MaFolder. Create private download links, add passwords and expiry dates, and find your files in one workspace.";
export const metadata = publicMetadata({ title, description, path: "/files" });

export default function Page() {
  const url = `${site.url}/files`;
  return <WorkspaceAccess view="files">
    <article className="mx-auto max-w-4xl space-y-4">
      <StructuredData data={{ "@context": "https://schema.org", "@graph": [
        { "@type": "WebPage", "@id": `${url}#webpage`, url, name: `${title} | MaFolder`, description, inLanguage: "en", isPartOf: { "@id": `${site.url}/#website` }, breadcrumb: { "@id": `${url}#breadcrumb` } },
        { "@type": "BreadcrumbList", "@id": `${url}#breadcrumb`, itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: site.url },
          { "@type": "ListItem", position: 2, name: "File sharing", item: url },
        ] },
      ] }} />
      <nav aria-label="Breadcrumb" className="flex gap-2 text-xs text-slate-500 dark:text-slate-400"><Link href="/" className="hover:underline">Home</Link><span aria-hidden="true">/</span><span aria-current="page">File sharing</span></nav>
      <header className="rounded-2xl border border-violet-100 bg-white p-4 shadow-sm dark:border-violet-950 dark:bg-slate-900">
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-violet-600 dark:text-violet-400"><span className="rounded-lg bg-violet-50 p-2 dark:bg-violet-950/50"><FolderOpen size={20} aria-hidden="true" /></span>Files, made simple</div>
        <h1 className="max-w-xl text-2xl font-bold leading-tight tracking-tight md:text-3xl">Share files online.<br className="hidden sm:block" /> Keep your transfers in reach.</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">Send files with a private download link, set a password and expiry date, and keep your transfers organized. MaFolder works in your browser, with no app to install.</p>
        <div className="mt-4 flex flex-wrap gap-2"><Link href="/#create-transfer" className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-violet-700 sm:text-sm"><UploadCloud size={16} aria-hidden="true" />Create a transfer</Link><Link href="/login" className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 sm:text-sm dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"><LogIn size={16} aria-hidden="true" />Log in to My files</Link></div>
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">No account needed to send files. <Link href="/register" className="font-medium text-violet-600 hover:underline dark:text-violet-400">Create an account</Link> to manage your transfers in one workspace.</p>
      </header>
      <section aria-label="File sharing features" className="grid gap-3 sm:grid-cols-3">{[
        [FolderOpen, "Find your files", "Sign in to find files across your transfers and open their management pages."],
        [Link2, "Share one link", "Send multiple files together and share the download link or its QR code."],
        [Clock, "Set your limits", "Choose an expiry date, add an optional password, and set a download limit."],
      ].map(([Icon, heading, text]) => <div key={heading} className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"><Icon size={19} aria-hidden="true" className="mb-2 text-violet-600 dark:text-violet-400" /><h2 className="text-sm font-semibold">{heading}</h2><p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{text}</p></div>)}</section>
      <section aria-labelledby="files-sharing-steps" className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><div className="flex flex-wrap items-center justify-between gap-2"><h2 id="files-sharing-steps" className="text-base font-semibold">From upload to download in three steps</h2><Link href="/how-it-works" className="inline-flex items-center gap-1 text-xs font-medium text-violet-600 hover:underline dark:text-violet-400">Full guide<ArrowRight size={14} aria-hidden="true" /></Link></div><ol className="mt-3 grid gap-3 text-sm sm:grid-cols-3">{[["Choose your files", "Select files and review the upload limits shown."], ["Create a transfer", "Choose access settings and wait for the upload to finish."], ["Send the link", "Share your download link and send any password separately."]].map(([heading, text], index) => <li key={heading} className="flex items-start gap-2"><span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-violet-50 text-xs font-semibold text-violet-700 dark:bg-violet-950 dark:text-violet-300">{index + 1}</span><div><h3 className="text-sm font-medium">{heading}</h3><p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{text}</p></div></li>)}</ol></section>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400"><Link href="/phone-to-pc" className="inline-flex min-h-9 items-center gap-2 font-medium text-violet-600 hover:underline dark:text-violet-400"><Smartphone size={16} aria-hidden="true" />Sending from your phone? Try Phone to PC<ArrowRight size={14} aria-hidden="true" /></Link><Link href="/security" className="hover:underline">Read about privacy and file security</Link></div>
    </article>
  </WorkspaceAccess>;
}
