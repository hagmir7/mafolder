"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Package,
  Plus,
  FolderOpen,
  LayoutDashboard,
  Settings,
  Shield,
  Moon,
  Sun,
  LogOut,
  Link2,
  Smartphone,
  Mail,
  Code2,
  BookOpen,
} from "lucide-react";
import { api, bytes } from "@/lib/api";
import PageTransition from "@/components/PageTransition";
import { LogIn, UserPlus } from "lucide-react";
export default function Shell({ children }) {
  const path = usePathname();
  const [dark, setDark] = useState(false);
  const me = useQuery({
    queryKey: ["me"],
    queryFn: ({ signal }) => api("auth/me", { signal }),
    retry: false,
  });
  useEffect(() => {
    const d = localStorage.getItem("theme") === "dark";
    setDark(d);
    document.documentElement.classList.toggle("dark", d);
  }, []);
  function theme() {
    const d = !dark;
    setDark(d);
    localStorage.setItem("theme", d ? "dark" : "light");
    document.documentElement.classList.toggle("dark", d);
  }
  const links = [
    ["/", Plus, "New transfer"],
    ["/share-folder", FolderOpen, "Share folder"],
    ["/phone-to-pc", Smartphone, "Phone to PC"],
    ["/send-by-email", Mail, "Send by email"],
    ["/dashboard", LayoutDashboard, "Overview", true],
    ["/files", FolderOpen, "My files", true],
    ["/manage", Link2, "Guest transfers", true],
    ["/settings", Settings, "Settings", true],
    ["/developers", Code2, "Developer API"],
    ["/blog", BookOpen, "Blog"],
  ];
  return (
    <div className="min-h-screen md:flex [&_button]:min-h-9 [&_button]:min-w-9 [&_button>svg]:shrink-0">
      <aside className="flex items-center gap-3 border-b p-3 md:fixed md:inset-y-0 md:left-0 md:z-20 md:w-52 md:flex-col md:items-stretch md:border-r md:border-b-0 border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <Link
          href="/"
          aria-label="MaFolder home"
          className="flex shrink-0 items-center gap-2 text-2xl font-extrabold tracking-tight"
        >
          <span className="flex rounded-lg bg-violet-600 p-2 text-white">
            <Package size={23} />
          </span>
          <span className="hidden sm:inline">
            MaFolder
            <span className="text-violet-600 dark:text-violet-400">.</span>
          </span>
        </Link>
        <div className="mt-6 mb-2 hidden px-3 text-xs font-semibold tracking-widest md:block text-slate-500 dark:text-slate-400">
          YOUR WORKSPACE
        </div>
        <nav aria-label="Workspace" className="ml-auto flex min-w-0 gap-1 overflow-x-auto md:ml-0 md:block md:w-full">
          {links.filter(([, , , requiresLogin]) => !requiresLogin || !!me.data?.user).map(([href, Icon, label]) => (
            <Link
              key={href}
              href={href}
              aria-label={label}
              title={label}
              aria-current={path === href ? "page" : undefined}
              className={
                path === href
                  ? "flex shrink-0 items-center gap-2 rounded-lg p-2 text-sm font-medium transition-colors hover:bg-violet-50 dark:hover:bg-violet-950/50 md:mb-1 md:w-full md:px-3 bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300"
                  : "flex shrink-0 items-center gap-2 rounded-lg p-2 text-sm font-medium transition-colors hover:bg-violet-50 dark:hover:bg-violet-950/50 md:mb-1 md:w-full md:px-3 text-slate-500 dark:text-slate-400"
              }
            >
              <div className="flex gap-2">
                <Icon size={19} />
                <span className="hidden md:inline">{label}</span>
              </div>
              {href === "/" && (
                <span className="ml-auto hidden rounded border border-violet-200 px-1 text-xs dark:border-violet-800 md:inline">
                  N
                </span>
              )}
            </Link>
          ))}
          {me.data?.user?.is_admin && (
            <Link
              href="/admin"
              aria-label="Administration"
              className="flex shrink-0 items-center gap-2 rounded-lg p-2 text-sm font-medium transition-colors hover:bg-violet-50 dark:hover:bg-violet-950/50 md:mb-1 md:w-full md:px-3 text-slate-500 dark:text-slate-400"
            >
              <Shield size={19} />
              <span className="hidden md:inline">Administration</span>
            </Link>
          )}
        </nav>
        <div className="mt-auto hidden w-full pt-4 md:block">
          {me.data?.user ? (
            <>
              <div className="mb-3 rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800 [&>strong]:ml-1.5 [&>strong]:text-slate-700 dark:[&>strong]:text-slate-200 [&>span]:my-2 [&>span]:block text-slate-500 dark:text-slate-400">
                <div className="flex gap-2">
                  <FolderOpen size={17} />
                  <strong>Your storage</strong>
                </div>
                <span>
                  {bytes(me.data.storage_bytes)} of {bytes(me.data.quota_bytes)}
                </span>
                <progress
                  value={me.data.storage_bytes}
                  max={me.data.quota_bytes}
                  className="h-1.5 w-full overflow-hidden rounded-full accent-violet-600 dark:accent-violet-400"
                />
              </div>
              <div className="flex items-center gap-2 text-xs [&_strong]:block [&_small]:block [&_small]:text-slate-500 dark:[&_small]:text-slate-400 [&>button]:ml-auto">
                <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full font-semibold bg-violet-50 dark:bg-violet-950/50 text-violet-600 dark:text-violet-400">
                  {me.data.user.name[0]}
                </span>
                <div>
                  <strong>{me.data.user.name}</strong>
                  <small>Personal account</small>
                </div>
                <button
                  className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400"
                  aria-label="Log out"
                  onClick={async () => {
                    await api("auth/logout", {
                      method: "POST",
                    });
                    location.href = "/";
                  }}
                >
                  <LogOut size={17} />
                </button>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-violet-100 bg-gradient-to-br from-violet-50 via-white to-white p-3 dark:border-violet-900/60 dark:from-violet-950/40 dark:via-slate-900 dark:to-slate-900">
              <div className="flex items-center gap-2">
                <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-600 dark:bg-violet-900/50 dark:text-violet-300">
                  <FolderOpen size={16} aria-hidden="true" />
                </span>
                <strong className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">Your workspace</strong>
              </div>
              <p className="mt-2 mb-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Find your transfers and manage shared links, all in one place.
              </p>
              <Link
                className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-2 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-violet-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 dark:bg-violet-500 dark:hover:bg-violet-400"
                href="/register"
              >
                <UserPlus size={15} className="shrink-0" aria-hidden="true" />Create free account
              </Link>
            </div>
          )}
        </div>
      </aside>
      <div className="flex min-h-screen min-w-0 flex-1 flex-col md:ml-52">
        <header className="sticky top-0 z-30 flex min-h-12 items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3 backdrop-blur-sm md:px-4 dark:border-slate-800 dark:bg-slate-900/95">
          <span className="min-w-0 truncate text-xs [&>span]:mx-2 [&>span]:text-slate-300 dark:[&>span]:text-slate-600 text-slate-500 dark:text-slate-400">
            Workspace <span>/</span>{" "}
            {links.find((x) => x[0] === path)?.[2] || ({ "/api-keys": "API keys", "/login": "Log in", "/register": "Create account", "/forgot-password": "Password recovery", "/reset-password": "Reset password", "/admin": "Administration", "/about": "About us", "/contact": "Contact us", "/abuse": "Abuse & DMCA", "/terms": "Terms of Service", "/privacy": "Privacy Policy", "/security": "Security", "/how-it-works": "How it works" })[path] || "Transfer"}
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            <Link href="/#create-transfer" onClick={(event) => { if (path === "/" && !document.getElementById("create-transfer")) { event.preventDefault(); location.reload(); } }} className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-violet-700 sm:px-3 sm:text-sm"><Plus size={17} aria-hidden="true" /><span>Create Transfer</span></Link>
            <button
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400"
              onClick={theme}
              aria-label="Toggle color theme"
            >
              {dark ? <Sun size={19} /> : <Moon size={19} />}
            </button>
            {!me.data?.user && (
              <Link
                href="/login"
                className="inline-flex min-h-9 min-w-9 items-center justify-center gap-1.5 px-1 text-xs font-medium hover:underline text-violet-600 sm:text-sm dark:text-violet-400"
              >
                <LogIn size={16} aria-hidden="true" /><span className="hidden sm:inline">Log in</span><span className="sr-only sm:hidden">Log in</span>
              </Link>
            )}
            <span className="hidden items-center gap-1.5 text-xs lg:inline-flex text-slate-500 dark:text-slate-400">
              <Shield size={14} /> Private by design
            </span>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 p-3 md:p-4 [&_[id]]:scroll-mt-20">
          <PageTransition>{children}</PageTransition>
        </main>
        <footer className="flex min-h-10 flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-3 py-3 text-xs text-slate-500 md:px-4 dark:border-slate-800 dark:text-slate-400 [&>span:nth-child(2)]:hidden xl:[&>span:nth-child(2)]:inline">
          <span>© {new Date().getFullYear()} MaFolder</span>
          <span>Thoughtfully simple file sharing.</span>
          <nav aria-label="Resources" className="flex flex-wrap items-center gap-x-4 gap-y-3 [&_a]:hover:underline">
            <Link href="/developers">Developers</Link>
            <Link href="/blog">Blog</Link>
            <Link href="/about">About us</Link>
            <Link href="/contact">Contact us</Link>
            <Link href="/how-it-works">How it works</Link>
            <Link href="/security">Security</Link>
            <Link href="/privacy">Privacy Policy</Link>
            <Link href="/abuse">Abuse &amp; DMCA</Link>
            <Link href="/terms">Terms of Service</Link>
          </nav>
        </footer>
      </div>
    </div>
  );
}
