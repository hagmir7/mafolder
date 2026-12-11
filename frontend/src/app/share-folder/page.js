import Link from "next/link";
import { FolderOpen, Link2, Download, LockKeyhole, Layers, UploadCloud } from "lucide-react";
import Upload from "@/components/Upload";
import StructuredData from "@/components/StructuredData";
import { publicMetadata, site } from "@/lib/seo";

const title = "Share Folders Online for Free";
const description = "Share folders online with a private link. Upload a folder, preserve subfolders in a ZIP download, and send large folders with optional passwords and expiry dates.";
export const metadata = {
  ...publicMetadata({ title, description, path: "/share-folder" }),
  keywords: ["share folder online", "send folder online", "transfer folder", "share large folders", "upload folder", "free folder sharing"],
};
const questions = [
  ["How do I share a folder online?", "Choose Browse folder or drag your folder into the upload area. Review its files, set an expiry and optional password, then create your transfer. Keep this tab open until the private share link is ready."],
  ["Will my folder structure be preserved?", "When your browser provides relative paths, MaFolder keeps subfolders in the Download ZIP archive. Individual file downloads do not recreate folders. Empty directories are not included, and empty files require uploading a ZIP instead. If exact structure matters, upload your own ZIP."],
  ["How large can my folder be?", "The uploader shows your current total size, individual file size, and file count limits. Default limits are 5 GiB per file, 5 GiB per guest transfer, and 10 GiB per signed-in transfer, with 20 files for guests or 100 when signed in. Service settings may change these limits. ZIP download availability also depends on the archive size limit."],
  ["Can I share a folder from my phone?", "Yes, if your browser and device support folder selection. If Browse folder is unavailable, compress the folder using your device's Files app and choose Upload a ZIP instead. You can also use Phone to PC for individual files."],
  ["Does the recipient need an account?", "No. Send the private transfer link and, if you set one, share the password separately. Recipients can download individual files or prepare a ZIP containing the folder. A ZIP may take time to prepare for larger transfers."],
  ["Are shared folders private?", "Transfers use private links and HTTPS. Optional passwords, expiration dates, and download limits help control access. Anyone with an unprotected link can access it, so share carefully. MaFolder is temporary transfer storage, not a permanent backup or an end-to-end encrypted vault."],
  ["Can I resume an interrupted folder upload?", "The existing upload controls let you pause, resume, or retry uploads. After a refresh, reselect the same original folder to resume a saved transfer. File names, relative paths, sizes, modification times, and sampled contents must still match."],
];

export default function ShareFolderPage() {
  const url = `${site.url}/share-folder`;
  return <div className="space-y-4">
    <StructuredData data={{ "@context": "https://schema.org", "@graph": [
      { "@type": "WebPage", "@id": `${url}#webpage`, url, name: `${title} | MaFolder`, description, inLanguage: "en", isPartOf: { "@id": `${site.url}/#website` }, breadcrumb: { "@id": `${url}#breadcrumb` } },
      { "@type": "BreadcrumbList", "@id": `${url}#breadcrumb`, itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: site.url }, { "@type": "ListItem", position: 2, name: "Share folder", item: url }] },
    ] }} />
    <nav aria-label="Breadcrumb" className="flex gap-2 text-xs text-slate-500 dark:text-slate-400"><Link href="/" className="hover:underline">Home</Link><span aria-hidden="true">/</span><span aria-current="page">Share folder</span></nav>
    <Upload folderMode />
    <section aria-labelledby="folder-how" className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <h2 id="folder-how" className="text-lg font-semibold">How to share a folder online</h2>
      <ol className="mt-3 grid gap-4 sm:grid-cols-3">{[
        [FolderOpen, "1. Choose your folder", "Select an entire project, photo album, or document folder. Review the files and subfolder paths before uploading."],
        [Link2, "2. Create a private link", "Choose your expiry, password, and download limit. Upload the folder and copy the ready transfer link."],
        [Download, "3. Download together", "Recipients open your link and choose Download ZIP to receive the files with their subfolder paths, then extract the archive."],
      ].map(([Icon, heading, text]) => <li key={heading} className="flex items-start gap-2"><Icon size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-violet-500" /><div><h3 className="text-sm font-semibold">{heading}</h3><p className="mt-1 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{text}</p></div></li>)}</ol>
    </section>
    <section aria-labelledby="folder-benefits"><h2 id="folder-benefits" className="mb-3 text-lg font-semibold">Send folders with less sorting</h2><div className="grid gap-3 sm:grid-cols-3">{[
      [Layers, "Keep projects organized", "Share one folder link instead of many attachments. Subfolders remain together in the generated ZIP where browser paths are available."],
      [LockKeyhole, "Control access", "Use a password, an expiry date, and download limits. Keep your management token safe so you can manage or remove a guest transfer."],
      [UploadCloud, "Transfer large folders", "Upload directly with the same chunked upload and progress controls as file transfers. Current account limits appear above the uploader."],
    ].map(([Icon, heading, text]) => <article key={heading} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><Icon size={20} aria-hidden="true" className="mb-2 text-violet-500" /><h3 className="text-sm font-semibold">{heading}</h3><p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{text}</p></article>)}</div></section>
    <section aria-labelledby="folder-limits" className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><h2 id="folder-limits" className="text-lg font-semibold">Folder sizes and supported devices</h2><p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">Every file counts toward the transfer total and file count shown in the uploader. The default service supports files up to 5 GiB. For folders with many small files, or devices without a folder picker, upload a ZIP to keep everything together as one file. Empty directories and file permissions are not preserved by browser folder uploads; a ZIP is the best choice for an exact copy.</p></section>
    <section aria-labelledby="folder-faq"><h2 id="folder-faq" className="mb-3 text-lg font-semibold">Folder sharing questions</h2><div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white px-4 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">{questions.map(([question, answer]) => <details key={question} className="py-3"><summary className="cursor-pointer text-sm font-medium focus-visible:outline-2 focus-visible:outline-violet-500">{question}</summary><p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{answer}</p></details>)}</div></section>
    <nav aria-label="Related sharing tools" className="flex flex-wrap gap-x-4 gap-y-2 text-sm font-medium text-violet-600 dark:text-violet-400"><Link href="/" className="hover:underline">Share File</Link><Link href="/how-it-works" className="hover:underline">Transfer Files</Link><Link href="/send-by-email" className="hover:underline">Send Large Files</Link><Link href="/security" className="hover:underline">Privacy and security</Link><Link href="/phone-to-pc" className="hover:underline">Phone to PC</Link></nav>
  </div>;
}
