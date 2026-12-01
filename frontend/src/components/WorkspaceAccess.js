"use client";

import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import ActionButton from "@/components/ActionButton";
import TransferList from "@/components/TransferList";
import SettingsForm from "@/components/SettingsForm";
import { api } from "@/lib/api";

export default function WorkspaceAccess({ children, view = "files" }) {
  const session = useQuery({
    queryKey: ["me"],
    queryFn: ({ signal }) => api("auth/me", { signal }),
    retry: false,
  });
  if (!session.error && session.data?.user?.id) {
    return <div data-nosnippet>{view === "settings" ? <SettingsForm /> : <TransferList fileMode={view === "files"} />}</div>;
  }
  return <>
    {children}
    {session.error && session.error.status !== 401 && <div role="alert" className="mx-auto mt-4 max-w-4xl rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"><p>We could not check your session. Your private workspace has not been loaded. Try again to open your workspace.</p><ActionButton icon={RefreshCw} busy={session.isFetching} onClick={() => session.refetch()} className="mt-2">Check session again</ActionButton></div>}
  </>;
}
