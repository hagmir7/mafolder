import Link from "next/link";
import { Smartphone, UploadCloud } from "lucide-react";
import { publicMetadata } from "@/lib/seo";

export const metadata = publicMetadata({
  title: "How to Use MaFolder: File Sharing and Phone to PC Guide",
  description:
    "Follow the MaFolder guide to upload and share files, transfer from phone to PC using a QR code, download files, and resume interrupted uploads.",
  path: "/how-it-works",
});

const steps = [
  [
    "Choose the files you want to share",
    "Open New transfer, tap Browse files, and select one or more files. On a computer, you can also drag files into the upload area. Check the selected filenames and remove anything you do not want to send. The uploader displays the current transfer limit.",
  ],
  [
    "Set the transfer's access rules",
    "Optionally add a title of up to 100 characters and a message. If the title is blank, the first filename is used, shortened to 100 characters. Choose an expiration period and, if needed, a password or a maximum number of download authorizations. Share the password separately from the link.",
  ],
  [
    "Upload and save your management access",
    "Select Create a transfer and keep the tab open while files upload. On mobile, the page moves to the progress area automatically. Watch each file's percentage, upload speed, and remaining time. Use Pause uploads, Resume uploads, or Retry uploads if needed. After upload, keep a secure copy of your guest management key and transfer ID so you can manage the transfer later.",
  ],
  [
    "Copy the link and send it to your recipient",
    "When the upload finishes, use Copy link, a sharing app, or the transfer QR code on the ready page. The QR code opens the same download link. Send a password separately if you set one. Keep your management key private: recipients only need the share link and any password. Files may be downloadable without malware scanning.",
  ],
  [
    "Preview or download the files",
    "Recipients can preview supported safe formats, download an individual file, or request a ZIP archive. ZIP preparation runs in the background. Expired and revoked transfers cannot receive new download authorizations.",
  ],
];
const phoneSteps = [
  ["On your PC: open Phone to PC", "Select Phone to PC in the workspace, then Show QR code. Leave this page open while you use your phone."],
  ["On your phone: scan the QR code", "Use your camera or QR reader and open the link. No account is required. The connection lasts 10 minutes; create a new QR code if it expires."],
  ["Choose files and tap Send to PC", "Select files from your phone, choose your transfer settings, and tap Send to PC. Keep the phone's upload tab open until it confirms Sent to your PC. You can also choose an existing guest transfer saved in that phone browser."],
  ["Download on your PC", "The PC automatically opens the transfer's file list. Enter the password if one was set, then select Download. Files are not saved to your PC automatically."],
];
const answers = [
  [
    "Do I need an account to send files?",
    "No. You can create a guest transfer without registering. An account gives you a dashboard, storage usage, transfer search, a file manager, and download notification preferences.",
  ],
  [
    "Can I resume a file upload after refreshing the page?",
    "Yes, while the upload session is valid. Reselect the original files when prompted. MaFolder checks their identity and reconciles completed multipart parts with storage. Your browser does not automatically retain access to the original file bytes.",
  ],
  [
    "What counts toward a download limit?",
    "Each authorized individual-file download consumes one count. Each authorized ZIP download also consumes one count. Previews and ZIP preparation do not. Authorization records do not prove that every byte reached the recipient.",
  ],
  [
    "How do I manage a transfer I sent as a guest?",
    "Open Guest transfers in the browser you used to create it, or enter your saved transfer ID and management key. The management key is different from the public share link and should never be sent to recipients.",
  ],
  [
    "Are files end-to-end encrypted?",
    "No. The server can read files to identify their type and generate previews and ZIP archives. Files are stored privately. Production installations need HTTPS and storage encryption. Read the security page for the full access and preview model.",
  ],
];

export default function HowItWorks() {
  return (
    <article className="max-w-4xl space-y-4">
      <nav
        aria-label="Breadcrumb"
        className="flex gap-2 text-xs text-slate-500 dark:text-slate-400"
      >
        <Link href="/" className="hover:underline">
          Home
        </Link>
        <span aria-hidden="true">/</span>
        <span>How it works</span>
      </nav>
      <header className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
          How to use MaFolder
        </h1>
        <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">
          A practical guide to sharing files, sending from your phone to your PC,
          and keeping control of your transfers. No account is needed to get started.
        </p>
      </header>
      <nav aria-label="Guide sections" className="flex flex-wrap gap-x-4 gap-y-2 text-sm font-medium text-violet-600 dark:text-violet-400">
        <a href="#share-files" className="hover:underline">Share files</a>
        <a href="#phone-to-pc" className="hover:underline">Phone to PC</a>
        <a href="#troubleshooting" className="hover:underline">Upload help</a>
        <a href="#sharing-questions" className="hover:underline">Common questions</a>
      </nav>
      <section
        id="share-files"
        aria-label="File-sharing steps"
        className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
      >
        <h2 className="mb-3 text-lg font-semibold">Send files with a private link</h2>
        <ol className="list-decimal space-y-4 pl-5">
          {steps.map(([title, description]) => (
            <li
              key={title}
              className="pl-1 marker:text-violet-600 dark:marker:text-violet-400"
            >
              <h3 className="mb-1 text-base font-semibold">{title}</h3>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {description}
              </p>
            </li>
          ))}
        </ol>
      </section>
      <section id="phone-to-pc" aria-labelledby="phone-guide-title" className="scroll-mt-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 id="phone-guide-title" className="mb-2 text-lg font-semibold">Transfer from your phone to your PC with a QR code</h2>
        <p className="mb-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">The PC displays the QR code and your phone scans it. Both devices need internet access; no cable or PC camera is needed. Keep the pairing link private so only your phone can send files to this connection.</p>
        <ol className="list-decimal space-y-3 pl-5 marker:text-violet-600 dark:marker:text-violet-400">
          {phoneSteps.map(([title, description]) => <li key={title} className="pl-1"><h3 className="mb-1 text-sm font-semibold">{title}</h3><p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{description}</p></li>)}
        </ol>
        <Link href="/phone-to-pc" className="mt-3 inline-flex items-center gap-2 rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-700"><Smartphone size={16} aria-hidden="true" />Connect your phone to this PC</Link>
      </section>
      <section id="troubleshooting" aria-labelledby="upload-help-title" className="scroll-mt-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 id="upload-help-title" className="mb-3 text-lg font-semibold">If an upload is interrupted</h2>
        <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          <li><strong>Connection dropped?</strong> Reconnect to the internet, then select Retry uploads. Use Resume uploads if you paused the transfer.</li>
          <li><strong>Page refreshed?</strong> In the same browser, open New transfer and reselect every original file in the saved upload prompt. Files must match the originals and the upload session must still be valid.</li>
          <li><strong>Phone stopped uploading?</strong> Return to the upload tab and keep the screen awake. Switching apps or locking the screen can interrupt uploads.</li>
          <li><strong>QR connection expired?</strong> Show a new QR code on the PC and scan it again. If your files already uploaded, select the existing guest transfer on your phone or share its download link.</li>
          <li><strong>Download unavailable?</strong> Check whether the transfer has expired, was deleted, or reached its download limit. Contact the sender for a new transfer if needed.</li>
        </ul>
        <Link href="/contact" className="mt-3 inline-block text-sm font-medium text-violet-600 hover:underline dark:text-violet-400">Contact support</Link>
      </section>
      <section aria-labelledby="sharing-questions">
        <h2 id="sharing-questions" className="mb-3 text-lg font-semibold">
          Common questions about file sharing
        </h2>
        <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white px-4 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {answers.map(([question, answer]) => (
            <details key={question} className="py-3">
              <summary className="cursor-pointer text-sm font-medium focus-visible:outline-2 focus-visible:outline-violet-500">
                {question}
              </summary>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {answer}
              </p>
            </details>
          ))}
        </div>
      </section>
      <div className="flex flex-wrap items-center gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-700"
        >
          <UploadCloud size={16} aria-hidden="true" />Start a file transfer
        </Link>
        <Link
          href="/security"
          className="text-sm font-medium text-violet-600 hover:underline dark:text-violet-400"
        >
          Read about security and privacy
        </Link>
      </div>
    </article>
  );
}
