// Crawler files describe only public inventory. They must not inherit session
// refresh cookies or the framework's HTML/RSC content-negotiation headers.
export function isPublicDiscoveryPath(path: string) {
  return path === "/sitemap.xml" || path === "/sitemap.txt" || path === "/robots.txt";
}

export async function publicDiscoveryResponse(request: Request, render: () => Promise<Response>) {
  if (!["GET", "HEAD"].includes(request.method)) return new Response(null, { status: 405, headers: { Allow: "GET, HEAD", "Cache-Control": "no-store" } });
  const response = await render();
  const headers = new Headers(response.headers);
  for (const name of ["Set-Cookie", "Vary", "Pragma", "Expires"]) headers.delete(name);
  if (response.ok || response.status === 304) {
    headers.set("Cache-Control", "public, max-age=0, must-revalidate");
    headers.set("Content-Type", new URL(request.url).pathname === "/sitemap.xml" ? "application/xml; charset=utf-8" : "text/plain; charset=utf-8");
  } else {
    headers.set("Cache-Control", "no-store");
    if (response.status >= 400) headers.set("X-Robots-Tag", "noindex, follow");
  }
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(request.method === "HEAD" ? null : response.body, { status: response.status, statusText: response.statusText, headers });
}
