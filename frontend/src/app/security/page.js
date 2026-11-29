import { publicMetadata } from "@/lib/seo";

export const metadata = publicMetadata({
  title: "File Sharing Security & Privacy",
  description:
    "Understand MaFolder's private storage, transfer passwords, expiration rules, malware checks, download records, and limits of file-sharing security.",
  path: "/security",
});

export default function Page() {
  return (
    <article className="rounded-xl p-4 border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 max-w-3xl">
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-widest uppercase text-violet-600 dark:text-violet-400">
        SECURITY & PRIVACY
      </div>
      <h1 className="mb-2 text-2xl leading-tight font-bold tracking-tight md:text-3xl">
        File sharing security and privacy
      </h1>
      <p>
        Files are stored privately. Share links grant bearer access: anyone who
        has a link can open the transfer, subject to its password, expiration
        and download limit.
      </p>
      <div className="my-4 border-t border-slate-200 dark:border-slate-800" />
      <h2 className="mb-2 text-base font-semibold tracking-tight">
        File preparation and malware scanning
      </h2>
      <p>
        Upload preparation verifies stored file sizes and identifies file types.
        Malware scanning is disabled by default. Files can become downloadable
        without a malware check and may contain harmful content. Open only files
        you expect and trust, and use antivirus protection on your own device.
      </p>
      <h2 className="mb-2 text-base font-semibold tracking-tight">
        Passwords and management keys
      </h2>
      <p>
        Passwords are hashed. Guest management keys are separate from share
        links and are stored in your browser so you can manage your transfers.
        Keep a secure copy: losing a key means losing management access. Do not
        share it with recipients.
      </p>
      <h2 className="mb-2 text-base font-semibold tracking-tight">
        Downloads and expiration
      </h2>
      <p>
        One authorized file download or ZIP download uses one count, even if the
        recipient does not finish receiving the bytes. Previews and preparing an
        archive use no counts. Already-issued storage URLs can work for up to
        two minutes after revocation.
      </p>
      <h2 className="mb-2 text-base font-semibold tracking-tight">
        Encryption and previews
      </h2>
      <p>
        This service is not end-to-end encrypted: the server can read files to
        identify their type and generate previews. Production operators must configure
        HTTPS and storage encryption. Image previews are re-encoded. Other
        supported media opens on an isolated storage origin. HTML and SVG are
        downloads only.
      </p>
      <h2 className="mb-2 text-base font-semibold tracking-tight">
        Minimal activity data
      </h2>
      <p>
        Download records contain a target, time, and authorization ID. They do
        not record recipient IP addresses or user agents. The default retention
        is 30 days. Use the report action on a transfer to flag abuse for
        administrator review.
      </p>
    </article>
  );
}
