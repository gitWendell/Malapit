import test from "node:test";
import assert from "node:assert/strict";
import { isPublicDiscoveryPath, publicDiscoveryResponse } from "../lib/public-discovery.ts";

test("only the exact public crawler file paths bypass sessions", () => {
  for (const path of ["/sitemap.xml", "/sitemap.txt", "/robots.txt"]) assert(isPublicDiscoveryPath(path));
  for (const path of ["/", "/api/data", "/api/rentals", "/rentals", "/auth/callback", "/sitemap.xml/private", "/sitemap.txt/private", "/robots.txt/", "/Sitemap.xml"]) assert(!isPublicDiscoveryPath(path));
});
test("public XML keeps its contents and drops cookies and HTML negotiation", async () => {
  const xml = '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>';
  const response = await publicDiscoveryResponse(new Request("https://malapit.pages.dev/sitemap.xml", { headers: { Cookie: "private-session=example" } }), async () => new Response(xml, { headers: { "Content-Type": "application/xml", "Cache-Control": "private, no-store", "Set-Cookie": "example=private; HttpOnly", Vary: "RSC, Next-Url", Pragma: "no-cache", Expires: "0" } }));
  assert.equal(response.status, 200); assert.equal(await response.text(), xml);
  assert.equal(response.headers.get("Content-Type"), "application/xml; charset=utf-8");
  assert.equal(response.headers.get("Cache-Control"), "public, max-age=0, must-revalidate");
  for (const key of ["Set-Cookie", "Vary", "Pragma", "Expires"]) assert.equal(response.headers.get(key), null);
});
test("robots is public UTF-8 text without caching it beyond the current request", async () => {
  const response = await publicDiscoveryResponse(new Request("https://malapit.pages.dev/robots.txt"), async () => new Response("User-Agent: *\nAllow: /\n"));
  assert.equal(response.headers.get("Content-Type"), "text/plain; charset=utf-8");
  assert.match(response.headers.get("Cache-Control"), /max-age=0/);
  assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
});
test("HEAD preserves response metadata and sends no body", async () => {
  const response = await publicDiscoveryResponse(new Request("https://malapit.pages.dev/sitemap.xml", { method: "HEAD" }), async () => new Response("public XML"));
  assert.equal(response.status, 200); assert.equal(await response.text(), "");
  assert.equal(response.headers.get("Content-Type"), "application/xml; charset=utf-8");
});
test("conditional not-modified responses keep public revalidation semantics", async () => {
  const response = await publicDiscoveryResponse(new Request("https://malapit.pages.dev/sitemap.xml"), async () => new Response(null, { status: 304, headers: { ETag: '"public-v1"' } }));
  assert.equal(response.status, 304); assert.equal(response.headers.get("ETag"), '"public-v1"');
  assert.equal(response.headers.get("X-Robots-Tag"), null);
  assert.equal(response.headers.get("Cache-Control"), "public, max-age=0, must-revalidate");
});
test("unsupported methods cannot invoke a crawler file renderer", async () => {
  for (const method of ["POST", "PATCH", "DELETE"]) {
    const response = await publicDiscoveryResponse(new Request("https://malapit.pages.dev/sitemap.xml", { method }), async () => { throw new Error("Must not render"); });
    assert.equal(response.status, 405); assert.equal(response.headers.get("Allow"), "GET, HEAD");
  }
});
test("backend errors remain errors and cannot be shared or cached as a valid sitemap", async () => {
  const response = await publicDiscoveryResponse(new Request("https://malapit.pages.dev/sitemap.xml"), async () => new Response("Unavailable", { status: 503, headers: { "Content-Type": "text/plain", "Set-Cookie": "private=example" } }));
  assert.equal(response.status, 503); assert.equal(await response.text(), "Unavailable");
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(response.headers.get("Content-Type"), "text/plain");
  assert.equal(response.headers.get("Set-Cookie"), null);
  assert.equal(response.headers.get("X-Robots-Tag"), "noindex, follow");
});
