import "./globals.css";
import localFont from "next/font/local";
import Providers from "@/components/Providers";
import Shell from "@/components/Shell";
import { site, siteName, siteDescription, privateRobots } from "@/lib/seo";
import { publisherConfig } from "@/lib/advertising";
const publisher = publisherConfig();
const inter = localFont({
  src: "./fonts/InterVariable.woff2",
  variable: "--font-inter",
  weight: "100 900",
  display: "swap",
});
export const metadata = {
  metadataBase: new URL(site.url),
  applicationName: siteName,
  title: { default: "MaFolder | Private File Sharing", template: "%s | MaFolder" },
  description: siteDescription,
  robots: privateRobots,
  referrer: "no-referrer",
  formatDetection: { telephone: false },
  verification: {
    google: "2T3CvI1auhQVDJDyZxy3AiW4Ek8mrlSy4YYCYf8CNcY",
  },
  ...(publisher ? { other: { "google-adsense-account": publisher.account } } : {}),
};
export default function RootLayout({ children }) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        {publisher && <script async src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${publisher.account}`} crossOrigin="anonymous" />}
      </head>
      <body className="bg-slate-50 font-[family-name:var(--font-inter)] text-sm leading-normal text-slate-800 antialiased dark:bg-slate-950 dark:text-slate-100 dark:scheme-dark [&_button]:cursor-pointer [&_button:disabled]:cursor-not-allowed [&_button:disabled]:opacity-50 [&_a:focus-visible]:outline-2 [&_a:focus-visible]:outline-offset-2 [&_a:focus-visible]:outline-violet-500 [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-offset-2 [&_button:focus-visible]:outline-violet-500">
        <Providers>
          <Shell>{children}</Shell>
        </Providers>
      </body>
    </html>
  );
}
