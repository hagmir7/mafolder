import Link from "next/link";
import { publicMetadata } from "@/lib/seo";

export const metadata = publicMetadata({
  title: "How to Share Files with a Private Link",
  description:
    "Learn how to upload multiple files, create a share link, add a password, resume an interrupted upload, and manage a guest transfer with MaFolder.",
  path: "/how-it-works",
});

const steps = [
  [
    "Choose the files you want to share",
    "Select one or more files or drag them into the upload area. The current transfer and file-size limits appear in the uploader. Large files use multipart uploads directly to private storage.",
  ],
  [
    "Set the transfer's access rules",
    "Optionally add a title of up to 100 characters and a message. If the title is blank, the first filename is used, shortened to 100 characters. Choose an expiration period and, if needed, a password or a maximum number of download authorizations. Share the password separately from the link.",
  ],
  [
    "Upload and save your management access",
    "Create the transfer and watch its progress. You can pause, resume, retry, or cancel. Guests receive a separate management key: keep a secure copy of that key and the transfer ID. Losing both your saved key and browser data means losing management access.",
  ],
  [
    "Copy the link and send it to your recipient",
    "Your share link becomes available after upload preparation finishes. Files may be downloadable without malware scanning. Anyone with the link can access an available transfer, subject to its password, expiration, and download limit.",
  ],
  [
    "Preview or download the files",
    "Recipients can preview supported safe formats, download an individual file, or request a ZIP archive. ZIP preparation runs in the background. Expired and revoked transfers cannot receive new download authorizations.",
  ],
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
          How to share files with a private link
        </h1>
        <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">
          Send multiple files in one transfer, control how long they are
          available, and give recipients a link to preview or download them.
        </p>
      </header>
      <section
        aria-label="File-sharing steps"
        className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
      >
        <ol className="list-decimal space-y-4 pl-5">
          {steps.map(([title, description]) => (
            <li
              key={title}
              className="pl-1 marker:text-violet-600 dark:marker:text-violet-400"
            >
              <h2 className="mb-1 text-base font-semibold">{title}</h2>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {description}
              </p>
            </li>
          ))}
        </ol>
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
          className="inline-flex rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-700"
        >
          Start a file transfer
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
