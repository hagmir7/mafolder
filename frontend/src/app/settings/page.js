import WorkspaceAccess from "@/components/WorkspaceAccess";
import WorkspaceLanding from "@/components/WorkspaceLanding";
import { workspacePages } from "@/lib/workspace-content";
import { publicMetadata } from "@/lib/seo";

const content = workspacePages.settings;
export const metadata = publicMetadata(content);
export default function Page() {
  return <WorkspaceAccess view="settings"><WorkspaceLanding content={content} /></WorkspaceAccess>;
}
