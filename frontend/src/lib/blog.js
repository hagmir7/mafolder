import "server-only";
import { cache } from "react";

function baseURL() {
  const url = new URL(process.env.BLOG_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000");
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error("Blog API must use an HTTP(S) URL without credentials.");
  // The local Laravel server listens on IPv4; Node may resolve localhost to IPv6.
  if (url.hostname === "localhost") url.hostname = "127.0.0.1";
  return url.origin;
}
async function read(path) {
  const response = await fetch(`${baseURL()}/api/v1/blog${path}`, { cache: "no-store", headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("The blog could not be loaded. Please try again later.");
  return response.json();
}
export function blogPageNumber(value) {
  if (value === undefined) return 1;
  if (typeof value !== "string" || !/^[1-9][0-9]{0,4}$/.test(value)) return null;
  return Number(value);
}
export const getBlogPosts = cache(page => read(`?page=${page}`));
export const getBlogPost = cache(slug => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length <= 120 ? read(`/${encodeURIComponent(slug)}`).then(result => result?.data || null) : Promise.resolve(null));
export async function getBlogSitemap() {
  return (await read("/sitemap")).data;
}
