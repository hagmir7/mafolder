import { createSitemap, site } from "@/lib/seo";
import { getBlogSitemap } from "@/lib/blog";
export const dynamic = "force-dynamic";
export default async function sitemap() {
  const pages = createSitemap();
  if (!site.indexingEnabled) return pages;
  const posts = await getBlogSitemap();
  return [...pages, ...posts.map(post => ({ url: `${site.url}/blog/${post.slug}`, lastModified: new Date(post.updated_at) }))];
}
