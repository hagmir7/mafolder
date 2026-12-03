import Upload from "@/components/Upload";
import AdBanner from "@/components/AdBanner";
import StructuredData from "@/components/StructuredData";
import {
  publicMetadata,
  siteDescription,
  websiteStructuredData,
} from "@/lib/seo";

export const metadata = publicMetadata({
  title: { absolute: "MaFolder | Private File Sharing & Large File Transfers" },
  description: siteDescription,
  path: "/",
});
export default function Home() {
  return (
    <>
      <StructuredData data={websiteStructuredData()} />
      <Upload />
      <AdBanner />
    </>
  );
}
