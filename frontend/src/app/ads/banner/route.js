// Security headers for this document are configured in next.config.mjs.
// A separate document supports the provider's document.write embed and keeps it
// out of React's DOM and the application's origin/storage.
export const dynamic = "force-static";
export const revalidate = 3600;

export function GET() {
  return new Response(`<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Advertisement</title>
<style>html,body{margin:0;width:300px;height:250px;overflow:hidden}</style></head>
<body>
<script>
  atOptions = {
    'key' : '26ce58264be81e02f519f432080bd8fb',
    'format' : 'iframe',
    'height' : 250,
    'width' : 300,
    'params' : {}
  };
</script>
<script data-cfasync="false" src="https://bauval.org/22/26ce58264be81e02f519f432080bd8fb"></script>
</body></html>`, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Robots-Tag": "noindex, nofollow, nosnippet, noimageindex",
      "Cache-Control": "public, max-age=300, s-maxage=3600",
      "Referrer-Policy": "strict-origin",
    },
  });
}
