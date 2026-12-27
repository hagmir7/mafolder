"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, BookOpen, Plus, Save, Send, Trash2, Eye, Pencil, ChevronLeft, ChevronRight, RefreshCw, ShieldBan } from "lucide-react";
import ActionButton from "@/components/ActionButton";
import BlogContent from "@/components/BlogContent";
import BlogEditor from "@/components/BlogEditor";
import { blogText, readBlogDocument } from "@/lib/blog-document";
import { api } from "@/lib/api";

const empty = { title: "", excerpt: "", content: JSON.stringify(readBlogDocument("")), content_format: "tiptap", is_published: false };
const field = "mt-1 block w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base focus:outline-2 focus:outline-violet-500 read-only:bg-slate-50 read-only:text-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:read-only:bg-slate-900 sm:text-sm";
const panel = "min-w-0 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 sm:p-4";
function values(post) {
  return { ...empty, title: post?.title || "", excerpt: post?.excerpt || "", content: JSON.stringify(readBlogDocument(post?.content || "", post?.content_format || "plain")), is_published: !!post?.is_published };
}

export default function BlogAdmin() {
  const client = useQueryClient();
  const session = useQuery({ queryKey: ["me"], queryFn: ({ signal }) => api("auth/me", { signal }), retry: false });
  const allowed = !!session.data?.user?.is_admin && !session.data?.user?.suspended && !session.error;
  const [page, setPage] = useState(1);
  const posts = useQuery({ queryKey: ["admin-blog", page], queryFn: ({ signal }) => api(`admin/blog?page=${page}`, { signal }), enabled: allowed, retry: false });
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ ...empty });
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [assetUploading, setAssetUploading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const inFlight = useRef(false);
  const errorArea = useRef(null);
  const editor = useRef(null);
  const dirty = JSON.stringify(form) !== JSON.stringify(values(editing));
  useEffect(() => {
    if (!error) return;
    errorArea.current?.focus({ preventScroll: true });
    errorArea.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [error]);
  function change(key, value) {
    setForm(previous => ({ ...previous, [key]: value }));
  }
  function select(post) {
    if (busy || assetUploading || dirty && !confirm("Discard the unsaved article changes?")) return;
    setEditing(post); setForm(values(post)); setError(""); setNotice(""); setPreview(false);
    requestAnimationFrame(() => editor.current?.scrollIntoView({ block: "start", behavior: "instant" }));
  }
  async function save(event) {
    event.preventDefault();
    if (inFlight.current || assetUploading) return;
    if (form.content.length > 100000) { setError("The article is too long. Please shorten it before saving."); return; }
    if (form.is_published && Array.from(blogText(form.content, "tiptap")).length < 100) { setError("Write at least 100 characters of article text before publishing."); return; }
    inFlight.current = true; setBusy(true); setError(""); setNotice("");
    try {
      const result = await api(editing ? `admin/blog/${editing.id}` : "admin/blog", { method: editing ? "PATCH" : "POST", body: form });
      setEditing(result.data); setForm(values(result.data));
      setNotice(result.data.is_published ? "Article published. It is now available on the public blog." : "Draft saved. It is hidden from the public blog.");
      await client.invalidateQueries({ queryKey: ["admin-blog"] });
    } catch (failure) { setError(Object.values(failure.data?.errors || {}).flat().join(" ") || failure.message); }
    finally { inFlight.current = false; setBusy(false); }
  }
  async function remove() {
    if (inFlight.current || !editing || !confirm("Permanently delete this article? This also removes it from the public blog.")) return;
    inFlight.current = true; setBusy(true); setError("");
    try {
      await api(`admin/blog/${editing.id}`, { method: "DELETE" });
      setEditing(null); setForm({ ...empty }); setNotice("Article deleted.");
      if (page > 1 && posts.data?.data.length === 1) setPage(page - 1);
      await client.invalidateQueries({ queryKey: ["admin-blog"] });
    } catch (failure) { setError(failure.message); }
    finally { inFlight.current = false; setBusy(false); }
  }
  if (session.isPending) return <p role="status">Checking administrator access...</p>;
  if (!allowed) return <section className={panel}><ShieldBan className="mb-2 size-6 text-violet-600" aria-hidden="true" /><h1 className="text-xl font-bold">Administrator access required</h1><p className="mt-2 text-sm text-slate-500">Only administrators can create, edit, or publish blog articles.</p><Link href="/login" className="mt-3 inline-flex min-h-9 items-center text-sm text-violet-700 underline dark:text-violet-300">Log in</Link>{session.error && <ActionButton className="ml-3" icon={RefreshCw} onClick={() => session.refetch()}>Check access again</ActionButton>}</section>;
  return <div className="space-y-4">
    <header className="flex flex-wrap items-start justify-between gap-3"><div><Link href="/admin" className="mb-2 inline-flex min-h-9 items-center gap-1 text-xs text-slate-500 hover:underline"><ArrowLeft size={14} aria-hidden="true" />Administration</Link><h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight"><BookOpen className="size-6 text-violet-600" aria-hidden="true" />Blog publishing</h1><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Write a draft, preview your article, and publish when it is ready.</p></div><div className="flex gap-2"><Link href="/blog" className="inline-flex min-h-9 items-center gap-1.5 px-2 text-sm text-violet-700 underline dark:text-violet-300"><Eye size={16} aria-hidden="true" />View blog</Link><ActionButton icon={Plus} disabled={busy || assetUploading} onClick={() => select(null)}>New article</ActionButton></div></header>
    {error && <p ref={errorArea} tabIndex={-1} role="alert" className="scroll-mt-20 rounded-lg bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">{error}</p>}
    {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">{notice}{editing?.is_published && <> <Link href={`/blog/${editing.slug}`} className="underline">Open published article</Link>.</>}</p>}
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(220px,0.7fr)_minmax(0,1.8fr)]">
      <section className={panel} aria-label="Blog articles"><h2 className="mb-3 font-semibold">Articles <span className="text-sm font-normal text-slate-500">{posts.data?.total ?? ""}</span></h2>{posts.isPending && <p role="status" className="text-sm text-slate-500">Loading articles...</p>}{posts.error && <div role="alert"><p className="text-sm text-rose-700">{posts.error.message}</p><ActionButton icon={RefreshCw} className="mt-2" onClick={() => posts.refetch()}>Retry loading</ActionButton></div>}{posts.data?.data.length === 0 && <p className="text-sm text-slate-500">No articles yet. Start your first draft.</p>}<ul className="divide-y divide-slate-200 dark:divide-slate-800">{posts.data?.data.map(post => <li key={post.id}><button type="button" disabled={busy || assetUploading} aria-current={editing?.id === post.id ? "true" : undefined} onClick={() => select(post)} className={`w-full rounded-lg px-2 py-3 text-left hover:bg-violet-50 dark:hover:bg-violet-950/40 ${editing?.id === post.id ? "bg-violet-50 dark:bg-violet-950/40" : ""}`}><span className="block text-sm font-semibold wrap-anywhere">{post.title}</span><span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-xs ${post.is_published ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300"}`}>{post.is_published ? "Published" : "Draft"}</span></button></li>)}</ul>{posts.data?.last_page > 1 && <div className="mt-3 flex items-center justify-between gap-2"><ActionButton icon={ChevronLeft} disabled={page === 1 || busy} onClick={() => setPage(page - 1)}>Previous</ActionButton><span className="text-xs text-slate-500">{page}/{posts.data.last_page}</span><ActionButton icon={ChevronRight} disabled={page >= posts.data.last_page || busy} onClick={() => setPage(page + 1)}>Next</ActionButton></div>}</section>
      <section ref={editor} className={`${panel} scroll-mt-20`} aria-label="Article editor"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">{editing ? "Edit article" : "New article"}{dirty && <span className="ml-2 text-xs font-normal text-amber-700 dark:text-amber-300">Unsaved changes</span>}</h2><ActionButton icon={preview ? Pencil : Eye} disabled={assetUploading} onClick={() => setPreview(value => !value)}>{preview ? "Edit content" : "Preview content"}</ActionButton></div>
        {preview ? <div className="space-y-3"><h3 className="text-2xl font-bold wrap-anywhere">{form.title || "Untitled article"}</h3><p className="text-sm leading-relaxed text-slate-500">{form.excerpt}</p><BlogContent content={form.content} format="tiptap" preview /></div> : <form onSubmit={save} className="space-y-3"><fieldset disabled={busy || assetUploading} className="min-w-0 space-y-3">
          <label className="block text-sm font-medium">Title<input value={form.title} onChange={event => change("title", event.target.value)} required minLength={3} maxLength={160} className={field} /></label>
          <div aria-label="Article URL" className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500 dark:bg-slate-950 dark:text-slate-400"><span className="font-medium">Article URL</span><p className="mt-1 wrap-anywhere">{editing?.slug ? `/blog/${editing.slug}` : "Generated automatically from your title when you save."}</p><p className="mt-1">Unique URLs stay fixed when the title changes.</p></div>
          <label className="block text-sm font-medium">Excerpt<textarea value={form.excerpt} onChange={event => change("excerpt", event.target.value)} required={form.is_published} minLength={form.is_published ? 80 : undefined} maxLength={320} rows={3} className={field} /></label><p className="text-xs text-slate-500">Use 80-320 characters when publishing. This appears on the blog and is also the search and social description.</p>
          <div><p className="mb-1.5 text-sm font-medium">Article content</p><BlogEditor key={editing?.id || "new"} value={form.content} onChange={value => change("content", value)} disabled={busy} onUploadChange={setAssetUploading} /><p id="blog-content-help" className="mt-2 text-xs leading-relaxed text-slate-500">Use headings, tables, images, file attachments, and text formatting. Write at least 100 characters of article text before publishing.</p></div>
          <p className="rounded-lg bg-violet-50 px-3 py-2 text-xs text-violet-800 dark:bg-violet-950/40 dark:text-violet-200">Your article title is used as the SEO title. Your excerpt is used as the search and social description.</p>
          <label className="flex min-h-9 items-center gap-2 text-sm font-medium"><input type="checkbox" checked={form.is_published} onChange={event => change("is_published", event.target.checked)} className="size-4 accent-violet-600" />Publish publicly</label><p className="text-xs text-slate-500">Leave unchecked to save a private draft. To unpublish an article, uncheck this option and save.</p>
          <div className="flex flex-wrap gap-2"><ActionButton type="submit" icon={form.is_published ? Send : Save} variant="primary" busy={busy} disabled={assetUploading}>{busy ? "Saving..." : form.is_published ? editing?.is_published ? "Save changes" : "Publish article" : "Save draft"}</ActionButton>{editing && <ActionButton icon={Trash2} variant="danger" onClick={remove} disabled={busy || assetUploading}>Delete article</ActionButton>}</div>
        </fieldset></form>}
      </section>
    </div>
  </div>;
}
