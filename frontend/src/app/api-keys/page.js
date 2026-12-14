import ApiKeys from "@/components/ApiKeys";
import { privateMetadata } from "@/lib/seo";
export const metadata = privateMetadata("API keys");
export default function Page() {
  return <div className="mx-auto max-w-4xl space-y-4"><header><h1 className="text-2xl font-bold tracking-tight">API keys</h1><p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Create server integrations, track usage, and revoke access whenever you need.</p></header><ApiKeys /></div>;
}
