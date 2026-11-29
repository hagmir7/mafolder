import DeviceReceiver from "@/components/DeviceReceiver";
import Link from "next/link";
import StructuredData from "@/components/StructuredData";
import { publicMetadata, site } from "@/lib/seo";

const title = "Phone to PC File Transfer with QR Code";
const description = "Transfer files from your phone to your PC with a QR code. Scan on your phone, upload in your browser, and download on your computer. No app or account needed.";
export const metadata = publicMetadata({ title, description, path: "/phone-to-pc" });

const questions = [
  ["How do I transfer files from my phone to my PC?", "Open this page on your computer and select Show QR code. Scan it with your phone camera, open the link, choose your files, and tap Send to PC. Keep both pages open. When the upload finishes, your PC opens the file list so you can download the files."],
  ["Do I need to install an app or create an account?", "No. MaFolder works in your phone and computer browsers. Use your phone camera or a QR reader to open the upload link. You can create a guest transfer without registering."],
  ["Do my phone and computer need the same Wi-Fi network?", "No. Both devices need internet access, but they can use different networks. Files are uploaded to MaFolder before they become available on your computer; this is not an offline or direct device-to-device transfer."],
  ["Can I send photos, videos, and documents?", "You can select photos, videos, documents, and other permitted file types from your phone. The uploader shows the current transfer limit and checks file sizes. Some file types are restricted, and your phone must allow the browser to access the files you select."],
  ["How long does the QR code last?", "The phone-to-PC connection lasts 10 minutes and accepts one transfer. If it expires, show a new QR code and scan it again. The transfer's download expiry is separate and is chosen when you upload."],
  ["Are the files downloaded to my PC automatically?", "No. Your PC opens the transfer page automatically, but you choose which files to download. If you set a transfer password, enter it before downloading. You can download files individually or prepare a ZIP archive."],
  ["How should I keep my transfer private?", "Keep the pairing QR code and phone upload link private: anyone with them can send a transfer to the connected PC. You can protect the resulting download link with a password and choose an expiry. Files may be unscanned, and transfers are not end-to-end encrypted."],
];

export default function Page() {
  const url = `${site.url}/phone-to-pc`;
  return <div className="mx-auto max-w-4xl space-y-4">
    <StructuredData data={{
      "@context": "https://schema.org",
      "@graph": [
        { "@type": "WebPage", "@id": `${url}#webpage`, url, name: `${title} | MaFolder`, description, inLanguage: "en", breadcrumb: { "@id": `${url}#breadcrumb` }, isPartOf: { "@id": `${site.url}/#website` } },
        { "@type": "BreadcrumbList", "@id": `${url}#breadcrumb`, itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: site.url },
          { "@type": "ListItem", position: 2, name: "Phone to PC", item: url },
        ] },
      ],
    }} />
    <nav aria-label="Breadcrumb" className="flex gap-2 text-xs text-slate-500 dark:text-slate-400"><Link href="/" className="hover:underline">Home</Link><span aria-hidden="true">/</span><span aria-current="page">Phone to PC</span></nav>
    <DeviceReceiver />
    <section aria-labelledby="phone-transfer-guide" className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <h2 id="phone-transfer-guide" className="text-lg font-semibold">Send files from your phone to your computer without a cable</h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">Move photos, videos, or work documents from your phone to a PC using a QR code and your browser. Show the code on the receiving computer, scan it on your phone, and upload the files you want to send. No app installation or account is required.</p>
      <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">Keep the computer page open and the phone upload tab active until the transfer finishes. The computer will open the file list, where you can download individual files or a ZIP. Both devices need internet access.</p>
      <Link href="/how-it-works#phone-to-pc" className="mt-3 inline-block text-sm font-medium text-violet-600 hover:underline dark:text-violet-400">Read the step-by-step phone to PC guide</Link>
    </section>
    <section aria-labelledby="phone-transfer-questions">
      <h2 id="phone-transfer-questions" className="mb-3 text-lg font-semibold">Phone to PC transfer questions</h2>
      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white px-4 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
        {questions.map(([question, answer]) => <details key={question} className="py-3"><summary className="cursor-pointer text-sm font-medium focus-visible:outline-2 focus-visible:outline-violet-500">{question}</summary><p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{answer}</p></details>)}
      </div>
    </section>
    <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">Learn about <Link href="/security" className="font-medium text-violet-600 hover:underline dark:text-violet-400">file sharing security</Link> or <Link href="/contact" className="font-medium text-violet-600 hover:underline dark:text-violet-400">contact support</Link> if you need help connecting your devices.</p>
  </div>;
}
