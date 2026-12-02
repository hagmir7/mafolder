import Link from "next/link";
import { Mail, ShieldCheck, UploadCloud, Send } from "lucide-react";
import EmailTransfer from "@/components/EmailTransfer";
import StructuredData from "@/components/StructuredData";
import { publicMetadata, site } from "@/lib/seo";

const title = "Send Large Files by Email";
const description = "Upload files and email a private MaFolder download link to your recipient. Send from your verified account, with optional passwords, expiry dates, and download limits.";
export const metadata = publicMetadata({ title, description, path: "/send-by-email" });
const questions = [
  ["How do I send files by email?", "Sign in and verify your account email. Enter the recipient's email, choose your files, and select Upload and send. MaFolder automatically emails the download link once the transfer is ready and shows a success message after the mail server accepts it."],
  ["Why must I verify my sender email?", "Verification confirms that you control the email address on your account. The From email field uses that verified address and cannot be edited to impersonate another sender. Replies are directed to your verified email."],
  ["Are my files attached to the email?", "No. The email contains a download link. Your recipient opens the transfer in their browser and chooses which files to download, subject to the password, expiry date, and download limit you set."],
  ["What is the file size limit?", "The uploader displays the current limits for your account. Files up to 5 GiB are supported with the default service configuration, and large files upload in resumable chunks. Limits may vary with service configuration."],
  ["Does the recipient need an account?", "No. Recipients can open the transfer link without an account. If you set a password, give it to them separately. Only email people who expect your files."],
];

export default function Page() {
  const url = `${site.url}/send-by-email`;
  return <div className="space-y-4">
    <StructuredData data={{ "@context": "https://schema.org", "@graph": [
      { "@type": "WebPage", "@id": `${url}#webpage`, url, name: `${title} | MaFolder`, description, inLanguage: "en", isPartOf: { "@id": `${site.url}/#website` }, breadcrumb: { "@id": `${url}#breadcrumb` } },
      { "@type": "BreadcrumbList", "@id": `${url}#breadcrumb`, itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: site.url }, { "@type": "ListItem", position: 2, name: "Send by email", item: url }] },
    ] }} />
    <nav aria-label="Breadcrumb" className="flex gap-2 text-xs text-slate-500 dark:text-slate-400"><Link href="/" className="hover:underline">Home</Link><span aria-hidden="true">/</span><span aria-current="page">Send by email</span></nav>
    <header className="rounded-xl border border-violet-100 bg-white p-4 dark:border-violet-950 dark:bg-slate-900"><p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-violet-600 dark:text-violet-400"><Mail size={18} aria-hidden="true" />A link, delivered</p><h1 className="text-2xl font-bold tracking-tight md:text-3xl">Send files by email.</h1><p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-500 dark:text-slate-400">Upload your files, enter a recipient, and send a private download link from your verified MaFolder account. Keep control with passwords, expiration dates, and download limits.</p></header>
    <EmailTransfer />
    <section aria-labelledby="email-sharing-guide" className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><h2 id="email-sharing-guide" className="text-base font-semibold">How to send large files by email</h2><ol className="mt-3 grid gap-3 sm:grid-cols-3">{[
      [ShieldCheck, "Verify your sender email", "Create an account and confirm your email address using the link in your inbox."],
      [UploadCloud, "Upload your files", "Enter the recipient's email, choose files, and set your transfer's access options."],
      [Send, "Email the download link", "The link is emailed automatically once the upload is ready. Wait for the success message, then recipients can open it in their browser."],
    ].map(([Icon, heading, text]) => <li key={heading} className="flex items-start gap-2"><Icon size={19} className="mt-0.5 shrink-0 text-violet-500" aria-hidden="true" /><div><h3 className="text-sm font-medium">{heading}</h3><p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{text}</p></div></li>)}</ol></section>
    <section aria-labelledby="email-sharing-questions"><h2 id="email-sharing-questions" className="mb-3 text-base font-semibold">Questions about sending files by email</h2><div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white px-4 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">{questions.map(([question, answer]) => <details key={question} className="py-3"><summary className="cursor-pointer text-sm font-medium focus-visible:outline-2 focus-visible:outline-violet-500">{question}</summary><p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{answer}</p></details>)}</div></section>
    <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">Prefer to share yourself? <Link href="/" className="font-medium text-violet-600 hover:underline dark:text-violet-400">Create a transfer link</Link>. Read about <Link href="/security" className="font-medium text-violet-600 hover:underline dark:text-violet-400">file sharing security</Link> or <Link href="/contact" className="font-medium text-violet-600 hover:underline dark:text-violet-400">contact support</Link>.</p>
  </div>;
}
