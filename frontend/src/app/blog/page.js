import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, BookOpen, ChevronLeft, ChevronRight } from "lucide-react";
import { getBlogPosts, blogPageNumber } from "@/lib/blog";
import { publicMetadata, site } from "@/lib/seo";

export const dynamic = "force-dynamic";
const description = "Read MaFolder guides and updates about sharing files and folders, sending large files, phone-to-PC transfers, and keeping control of your download links.";
export async function generateMetadata({ searchParams }) {
  const page = blogPageNumber((await searchParams).page);
  if (!page) notFound();
  const metadata = publicMetadata({ title: page === 1 ? "Blog & File Sharing Guides" : `Blog - Page ${page}`, description, path: "/blog" });
  const url = `${site.url}/blog${page === 1 ? "" : `?page=${page}`}`;
  return { ...metadata, alternates: { canonical: url }, openGraph: { ...metadata.openGraph, url } };
}
export default async function Blog({ searchParams }) {
  const page = blogPageNumber((await searchParams).page);
  if (!page) notFound();
  const posts = await getBlogPosts(page);
  if (page > 1 && !posts.data.length) notFound();
  return <div className="mx-auto max-w-5xl space-y-4">
    <header className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-violet-600 dark:text-violet-400"><BookOpen size={17} aria-hidden="true" />The MaFolder blog</p><h1 className="text-2xl font-bold tracking-tight sm:text-3xl">File sharing, made clearer.</h1><p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">Practical guides and updates to help you share files and folders, send large transfers, and keep control of the links you share.</p></header>
    {posts.data.length ? <div className="grid gap-3 sm:grid-cols-2">{posts.data.map(post => <article key={post.slug} className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><time dateTime={post.published_at} className="text-xs text-slate-500 dark:text-slate-400">{new Date(post.published_at).toLocaleDateString("en", { dateStyle: "long", timeZone: "UTC" })}</time><h2 className="mt-2 text-lg font-semibold tracking-tight wrap-anywhere"><Link href={`/blog/${post.slug}`} className="hover:text-violet-700 dark:hover:text-violet-300">{post.title}</Link></h2><p className="mt-2 flex-1 text-sm leading-relaxed wrap-anywhere text-slate-600 dark:text-slate-300">{post.excerpt}</p><Link href={`/blog/${post.slug}`} className="mt-3 inline-flex min-h-9 items-center gap-1.5 self-start text-sm font-medium text-violet-700 hover:underline dark:text-violet-300">Read article<span className="sr-only">: {post.title}</span><ArrowUpRight size={16} aria-hidden="true" /></Link></article>)}</div> : <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><h2 className="font-semibold">Guides are on the way</h2><p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">Our first articles will appear here once published. In the meantime, explore the <Link href="/how-it-works" className="text-violet-700 underline dark:text-violet-300">sharing guide</Link> or learn about <Link href="/security" className="text-violet-700 underline dark:text-violet-300">file sharing security</Link>.</p></section>}
    {posts.last_page > 1 && <nav aria-label="Blog pagination" className="flex flex-wrap items-center justify-between gap-3 text-sm"><span className="text-slate-500">Page {page} of {posts.last_page}</span><div className="flex gap-3">{page > 1 && <Link rel="prev" href={page === 2 ? "/blog" : `/blog?page=${page - 1}`} className="inline-flex min-h-9 items-center gap-1 text-violet-700 dark:text-violet-300"><ChevronLeft size={16} aria-hidden="true" />Previous</Link>}{page < posts.last_page && <Link rel="next" href={`/blog?page=${page + 1}`} className="inline-flex min-h-9 items-center gap-1 text-violet-700 dark:text-violet-300">Next<ChevronRight size={16} aria-hidden="true" /></Link>}</div></nav>}
    <p className="text-sm text-slate-500 dark:text-slate-400">Ready to share? <Link href="/" className="font-medium text-violet-700 underline dark:text-violet-300">Create a transfer</Link> or <Link href="/share-folder" className="font-medium text-violet-700 underline dark:text-violet-300">share a folder</Link>.</p>
  </div>;
}
