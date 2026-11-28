import { publisherConfig } from "@/lib/advertising";

export const dynamic = "force-dynamic";
export function GET() {
  const publisher = publisherConfig();
  return new Response(publisher?.adsTxt || "Advertising is not configured.\n", {
    status: publisher ? 200 : 404,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=300", "X-Robots-Tag": "noindex" },
  });
}
