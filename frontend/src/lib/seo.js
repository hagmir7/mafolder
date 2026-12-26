import { isIP } from "node:net";

export const siteName = "MaFolder";
export const siteDescription =
  "Upload multiple files, share a private link, and control downloads with passwords and expiration dates. Send files without creating an account.";
export const publicPaths = ["/", "/developers", "/share-folder", "/phone-to-pc", "/send-by-email", "/how-it-works", "/security", "/blog", "/about", "/contact", "/abuse", "/terms", "/privacy"];
export const privatePaths = [
  "/t",
  "/phone-upload",
  "/manage",
  "/dashboard",
  "/files",
  "/settings",
  "/admin",
  "/api-keys",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
];

export function getSiteConfig(env = process.env) {
  const url = new URL(env.SITE_URL || "http://localhost:3000");
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password
  ) {
    throw new Error("SITE_URL must be an HTTP(S) origin without credentials.");
  }
  const host = url.hostname.toLowerCase();
  if (["mafolder.com", "www.mafolder.com"].includes(host)) {
    url.hostname = "mafolder.com";
    url.protocol = "https:";
    url.port = "";
  }
  const local =
    host === "localhost" ||
    !host.includes(".") ||
    /\.(localhost|local|test|invalid)$/.test(host) ||
    isIP(host.replace(/^\[|\]$/g, "")) !== 0;
  return {
    url: url.origin,
    indexingEnabled:
      env.SEO_INDEXING_ENABLED === "true" &&
      url.protocol === "https:" &&
      !local,
  };
}

export const site = getSiteConfig();
export const privateRobots = {
  index: false,
  follow: false,
  nocache: true,
  googleBot: {
    index: false,
    follow: false,
    noimageindex: true,
    "max-snippet": 0,
  },
};

export function publicMetadata({ title, description, path }) {
  if (!publicPaths.includes(path) && !/^\/blog\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(path))
    throw new Error("Only allowlisted public pages may be indexable.");
  const url = new URL(path, site.url).href;
  const socialTitle =
    typeof title === "string" ? `${title} | ${siteName}` : title.absolute;
  return {
    title,
    description,
    alternates: { canonical: url },
    robots: site.indexingEnabled
      ? {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            "max-image-preview": "large",
          },
        }
      : privateRobots,
    openGraph: {
      type: "website",
      locale: "en_US",
      siteName,
      title: socialTitle,
      description,
      url,
      images: [
        {
          url: new URL("/social/og", site.url).href,
          width: 1200,
          height: 630,
          alt: "MaFolder — private file sharing with passwords and expiration controls",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description,
      images: [new URL("/social/og", site.url).href],
    },
  };
}

export function privateMetadata(title) {
  return { title, robots: privateRobots };
}

export function createSitemap(config = site) {
  return config.indexingEnabled
    ? publicPaths.map((path) => ({ url: new URL(path, config.url).href }))
    : [];
}

export function createRobots(config = site) {
  if (!config.indexingEnabled)
    return {
      rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/sanctum/", "/transfers", "/usage"] },
    };
  // Private HTML must remain crawlable so crawlers can see its noindex header/meta.
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/sanctum/", "/transfers", "/usage"] },
    sitemap: new URL("/sitemap.xml", config.url).href,
  };
}

export function websiteStructuredData() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${site.url}/#website`,
        name: siteName,
        url: site.url,
        description: siteDescription,
        inLanguage: "en",
      },
      {
        "@type": "WebApplication",
        "@id": `${site.url}/#application`,
        name: siteName,
        url: site.url,
        description: siteDescription,
        applicationCategory: "UtilitiesApplication",
        operatingSystem: "Web",
        featureList: [
          "Guest file transfers",
          "Multiple files per transfer",
          "Password-protected links",
          "Transfer expiration",
          "Download limits",
          "Resumable uploads",
        ],
      },
    ],
  };
}

export function serializeStructuredData(data) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
