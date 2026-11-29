import Link from "next/link";
import PublicInfoPage from "@/components/PublicInfoPage";
import { publicMetadata } from "@/lib/seo";
import { operatorName } from "@/lib/operator";

export const metadata = publicMetadata({ title: "About Us", description: "Learn about MaFolder, a file-sharing service for sending documents and media with private links, expiration dates, passwords, and download controls.", path: "/about" });

export default function About() {
  return <PublicInfoPage title="About us" eyebrow="A LITTLE SPACE FOR BIG IDEAS" intro="MaFolder helps you move files from your device to the people who need them, with a link and clear controls over access.">
    <section><h2>File sharing with a clear purpose</h2><p>Email attachments can be awkward for a folder of documents, a set of photographs, or a project handoff. MaFolder brings those files together in a transfer so your recipient can open one link, review the available files, and download what they need.</p><p>You can send a transfer as a guest or use an account to organize your transfers and check storage usage. Recipients can open a share link without creating an account.</p></section>
    <section><h2>You choose how a transfer is shared</h2><p>Set an expiration date, add a password, or limit download authorizations before sending your files. The ready page and download page offer a QR code, a copyable link, and sharing shortcuts. A management key is separate from the recipient link, so you can manage a guest transfer without giving recipients management access.</p><p>A share link grants access to anyone who has it, subject to the rules you set. Send passwords separately and keep management keys private.</p></section>
    <section><h2>Understand the limits before you upload</h2><p>MaFolder is temporary file delivery, not permanent backup. Keep your original files. Transfers can expire, be revoked, or reach their download limit. A download count records authorization, rather than proof that every byte reached a recipient.</p><p>The service is not end-to-end encrypted. Its server can process files for security checks, previews, and ZIP archives. Read our <Link href="/security">security explanation</Link> before sharing sensitive material.</p></section>
    <section><h2>Responsible sharing</h2><p>Only upload files you own or have permission to share. Harmful, illegal, exploitative, or infringing content is prohibited. Each available transfer has a report action, and our <Link href="/contact">contact page</Link> accepts support, privacy, copyright, and abuse inquiries.</p></section>
    <section><h2>Who operates MaFolder?</h2><p>{operatorName} is responsible for this installation of MaFolder. Use the <Link href="/contact">support form</Link> to contact the operator about the service or your data. Our <Link href="/how-it-works">step-by-step guide</Link> explains uploads, recipient access, and guest management.</p></section>
  </PublicInfoPage>;
}
