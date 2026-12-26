import Link from "next/link";
export default function BlogNotFound() {
  return <section className="mx-auto max-w-3xl rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><h1 className="text-2xl font-bold">Article not found</h1><p className="mt-2 text-sm text-slate-500 dark:text-slate-400">This article is unavailable or has not been published.</p><Link href="/blog" className="mt-3 inline-flex min-h-9 items-center text-sm font-medium text-violet-700 underline dark:text-violet-300">Return to the blog</Link></section>;
}
