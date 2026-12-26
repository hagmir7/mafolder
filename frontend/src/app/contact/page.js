import Link from "next/link";
import ContactForm from "@/components/ContactForm";
import PublicInfoPage from "@/components/PublicInfoPage";
import { publicMetadata } from "@/lib/seo";
import { operatorName, supportEmail } from "@/lib/operator";

export const metadata = publicMetadata({ title: "Contact Us", description: "Contact MaFolder for file-transfer support, feedback, privacy requests, copyright concerns, or abuse reports using our support form.", path: "/contact" });

export default function Contact() {
  return <PublicInfoPage title="Contact us" eyebrow="LET’S KEEP THINGS MOVING" intro="Need help with a transfer or have a question about MaFolder? Send a message to the service operator.">
    <div className="grid gap-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <section><h2>Send a message</h2><p className="mb-4">Messages go to {operatorName}'s support inbox. Include a reply email so the operator can follow up. Sending a message does not guarantee an immediate response.</p><ContactForm /></section>
      <div className="space-y-4">
        <section><h2>Before you send</h2><p>For upload, password, and download-limit questions, our <Link href="/how-it-works">sharing guide</Link> may help. Include the transfer URL and a description of what went wrong if they are relevant.</p><p>Never send your account password, transfer password, management key, or sensitive file contents.</p></section>
        <section><h2>Abuse and copyright</h2><p>Use <Link href="/abuse">Abuse &amp; DMCA</Link> for reporting instructions and copyright notice requirements, or the report action on the download page. Include the transfer URL and enough detail to identify the concern. For copyright requests, explain your rights to the material and the work affected.</p></section>
        <section><h2>Privacy requests</h2><p>Choose Privacy for data access, correction, or deletion requests. See the <Link href="/privacy">Privacy Policy</Link> for information about data handling.</p>{supportEmail && <p>You can also email <a href={`mailto:${supportEmail}`}>{supportEmail}</a>.</p>}</section>
      </div>
    </div>
  </PublicInfoPage>;
}
