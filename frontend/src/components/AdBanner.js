export default function AdBanner() {
  return (
    <aside aria-label="Advertisement" className="my-6 flex min-w-0 flex-col items-center gap-2">
      <span className="text-xs text-slate-500 dark:text-slate-400">Advertisement</span>
      <iframe
        title="Advertisement"
        src="/ads/banner"
        width="300"
        height="250"
        className="max-w-full border-0"
        referrerPolicy="strict-origin"
        sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
      />
    </aside>
  );
}
