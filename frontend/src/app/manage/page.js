"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { FolderOpen, KeyRound } from "lucide-react";
export default function Page() {
  const [guests, setGuests] = useState([]),
    [id, setId] = useState(""),
    [key, setKey] = useState("");
  useEffect(() => {
    try {
      setGuests(JSON.parse(localStorage.getItem("parcel-guests") || "[]"));
    } catch {}
  }, []);
  function open(e) {
    e.preventDefault();
    if (!/^[a-f0-9-]{36}$/.test(id) || !/^[a-f0-9]{64}$/.test(key)) return;
    const items = [
      ...guests.filter((g) => g.id !== id),
      {
        id,
        key,
        title: "Recovered transfer",
      },
    ];
    localStorage.setItem("parcel-guests", JSON.stringify(items));
    location.href = `/manage/${id}`;
  }
  return (
    <>
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-widest uppercase text-violet-600 dark:text-violet-400">
        NO ACCOUNT, STILL IN CONTROL
      </div>
      <h1 className="mb-2 text-2xl leading-tight font-bold tracking-tight md:text-3xl">
        Your guest transfers.
      </h1>
      <p className="mb-4 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
        Management credentials are stored only in this browser. Save a secure
        copy elsewhere.
      </p>
      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {guests.length ? (
          guests.map((g) => (
            <Link
              key={g.id}
              className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-3 last:border-0 dark:border-slate-800"
              href={`/manage/${g.id}`}
            >
              <FolderOpen size={20} />
              <span className="min-w-0 flex-1 [&_strong]:block [&_strong]:text-sm [&_strong]:wrap-anywhere [&_small]:text-xs [&_small]:text-slate-500 dark:[&_small]:text-slate-400">
                <strong>{g.title}</strong>
                <small>{g.id}</small>
              </span>
              <span className="text-sm font-medium hover:underline text-violet-600 dark:text-violet-400">
                Manage
              </span>
            </Link>
          ))
        ) : (
          <p className="mb-4 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            No guest credentials saved in this browser.
          </p>
        )}
      </div>
      <form
        className="rounded-xl p-4 border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 mx-auto my-4 max-w-md [&>h1]:text-2xl"
        onSubmit={open}
      >
        <h2 className="mb-2 text-base font-semibold tracking-tight">
          Recover management access
        </h2>
        <p className="mb-4 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
          Use the transfer ID and separate management key you saved.
        </p>
        <label className="mb-3 block [&>span]:mb-1.5 [&>span]:block [&>span]:text-sm [&>span]:font-medium [&>small]:mt-1 [&>small]:block [&>small]:text-xs [&>small]:text-slate-500 dark:[&>small]:text-slate-400">
          <span>Transfer ID</span>
          <input
            required
            pattern="[a-f0-9-]{36}"
            value={id}
            onChange={(e) => setId(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-2 focus:outline-offset-1 focus:outline-violet-500 disabled:opacity-50 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </label>
        <label className="mb-3 block [&>span]:mb-1.5 [&>span]:block [&>span]:text-sm [&>span]:font-medium [&>small]:mt-1 [&>small]:block [&>small]:text-xs [&>small]:text-slate-500 dark:[&>small]:text-slate-400">
          <span>Management key</span>
          <input
            required
            pattern="[a-f0-9]{64}"
            type="password"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:border-violet-500 focus:outline-2 focus:outline-offset-1 focus:outline-violet-500 disabled:opacity-50 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </label>
        <button className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-50 border-transparent bg-violet-600 text-white hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-600 w-full">
          <KeyRound size={16} aria-hidden="true" />Open transfer
        </button>
      </form>
    </>
  );
}
