import Link from "next/link";
import { notFound } from "next/navigation";
import { getBlogPost } from "@/lib/blog";
import { publicMetadata, site } from "@/lib/seo";
import BlogContent from "@/components/BlogContent";
import StructuredData from "@/components/StructuredData";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }) {
  const post = await getBlogPost((await params).slug);
  if (!post) notFound();
  const metadata = publicMetadata({ title: post.meta_title || post.title, description: post.meta_description || post.excerpt, path: `/blog/${post.slug}` });
  return { ...metadata, openGraph: { ...metadata.openGraph, type: "article", publishedTime: post.published_at, modifiedTime: post.updated_at } };
}
export default async function BlogArticle({ params }) {
  const post = await getBlogPost((await params).slug);
  if (!post) notFound();
  const url = `${site.url}/blog/${post.slug}`;
  return <article className="mx-auto max-w-3xl space-y-4">
    <StructuredData data={{ "@context": "https://schema.org", "@type": "BlogPosting", headline: post.title, description: post.excerpt, datePublished: post.published_at, dateModified: post.updated_at, mainEntityOfPage: url, url, author: { "@type": "Organization", name: "MaFolder", url: site.url }, publisher: { "@type": "Organization", name: "MaFolder", url: site.url } }} />
    <nav aria-label="Breadcrumb" className="flex flex-wrap gap-2 text-sm text-slate-500 dark:text-slate-400"><Link href="/" className="hover:underline">Home</Link><span aria-hidden="true">/</span><Link href="/blog" className="hover:underline">Blog</Link><span aria-hidden="true">/</span><span aria-current="page" className="min-w-0 wrap-anywhere">{post.title}</span></nav>
    <header className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><p className="text-xs font-medium text-slate-500 dark:text-slate-400">MaFolder &middot; <time dateTime={post.published_at}>{new Date(post.published_at).toLocaleDateString("en", { dateStyle: "long", timeZone: "UTC" })}</time></p><h1 className="mt-2 text-2xl font-bold tracking-tight wrap-anywhere sm:text-3xl">{post.title}</h1><p className="mt-3 text-base leading-relaxed wrap-anywhere text-slate-600 dark:text-slate-300">{post.excerpt}</p></header>
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5"><BlogContent content={post.content} /></div>
    <nav aria-label="Related blog links" className="flex flex-wrap gap-x-4 gap-y-2 text-sm font-medium text-violet-700 dark:text-violet-300"><Link href="/blog" className="min-h-9 hover:underline">All articles</Link><Link href="/" className="min-h-9 hover:underline">Share files</Link><Link href="/share-folder" className="min-h-9 hover:underline">Share folders</Link><Link href="/abuse" className="min-h-9 hover:underline">Report a concern</Link></nav>
  </article>;
}
