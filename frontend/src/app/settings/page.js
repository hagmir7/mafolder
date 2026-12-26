import WorkspaceAccess from "@/components/WorkspaceAccess";
import WorkspaceLanding from "@/components/WorkspaceLanding";
import { workspacePages } from "@/lib/workspace-content";
import { privateMetadata } from "@/lib/seo";

const content = workspacePages.settings;
export const metadata = ({ ...privateMetadata(content.title), description: content.description });
export default function Page() {
  return <WorkspaceAccess view="settings"><WorkspaceLanding content={content} /></WorkspaceAccess>;
}
