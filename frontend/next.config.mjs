import { privatePaths, site } from "./src/lib/seo.js";
import { bannerContentSecurityPolicy, googleAdOrigins, publisherConfig } from "./src/lib/advertising.js";

const adSources = publisherConfig() ? googleAdOrigins.join(" ") : "";

const api = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const storage =
  process.env.NEXT_PUBLIC_STORAGE_ORIGIN || "http://storage.localhost:9000";
export default {
  output: "standalone",
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www\\.mafolder\\.com" }],
        destination: "https://mafolder.com/:path*",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          ...(!site.indexingEnabled
            ? [
                {
                  key: "X-Robots-Tag",
                  value: "noindex, nofollow, nosnippet, noimageindex",
                },
              ]
            : []),
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Content-Security-Policy",
            value: `default-src 'self'; script-src 'self' 'unsafe-inline' ${adSources}; style-src 'self' 'unsafe-inline' ${adSources}; img-src 'self' blob: data: ${api} ${storage} ${adSources}; connect-src 'self' ${api} ${storage} ${adSources}; media-src 'self' blob: ${api} ${storage}; frame-src 'self' ${adSources}; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`,
          },
        ],
      },
      {
        source: "/ads/banner",
        headers: [
          { key: "Content-Security-Policy", value: bannerContentSecurityPolicy },
          { key: "Referrer-Policy", value: "strict-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, nosnippet, noimageindex" },
        ],
      },
      ...["/developer-openapi.json", "/examples/upload.mjs"].map((path) => ({
        source: path,
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      })),
      ...privatePaths.map((path) => ({
        source: `${path}/:path*`,
        headers: [
          {
            key: "X-Robots-Tag",
            value: "noindex, nofollow, nosnippet, noimageindex",
          },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      })),
    ];
  },
};
