// Read-only checks. No account, paid SEO API, production writes or Google submission.
import assert from "node:assert/strict";
import { PUBLIC_SITE_URL } from "../lib/release.ts";
const base = new URL(process.argv[2] ?? PUBLIC_SITE_URL);
assert(["https:", "http:"].includes(base.protocol) && !base.username && !base.password, "Provide an HTTP(S) site URL without credentials.");
const publicOrigin = new URL(PUBLIC_SITE_URL).origin;
let checks = 0;
function verify(value, label) { assert(value, label); checks++; console.log("PASS " + label); }
function canonicalMatches(actual, expected) {
  // URL serialization may omit the root slash; both forms identify the same page.
  try { return new URL(actual).href === new URL(expected).href; } catch { return false; }
}
async function get(path, method = "GET") {
  const response = await fetch(new URL(path, base.origin), { method, redirect: "manual", signal: AbortSignal.timeout(20000), headers: { "User-Agent": "facebookexternalhit/1.1 (Malapit read-only SEO check)" } });
  return { response, text: method === "HEAD" ? "" : await response.text() };
}
function attrs(tag) { return Object.fromEntries([...tag.matchAll(/([:\w-]+)=(['"])([\s\S]*?)\2/g)].map(match => [match[1], match[3].replaceAll("&amp;", "&")])); }
function metadata(html) {
  const head = html.split("</head>")[0], tags = [...head.matchAll(/<(?:meta|link)\b[^>]*>/g)].map(match => attrs(match[0]));
  return { tags, title: head.match(/<title>([\s\S]*?)<\/title>/)?.[1], canonical: tags.find(tag => tag.rel === "canonical")?.href, description: tags.find(tag => tag.name === "description")?.content, image: tags.find(tag => tag.property === "og:image")?.content };
}

const home = await get("/"); verify(home.response.ok, "Homepage responds"); verify(canonicalMatches(metadata(home.text).canonical, PUBLIC_SITE_URL + "/"), "Homepage canonical uses the public address");
const directory = await get("/rentals"), directoryMeta = metadata(directory.text);
verify(directory.response.ok && directory.text.includes("<h1>Rentals in the Philippines</h1>"), "Directory content is readable before JavaScript");
verify(canonicalMatches(directoryMeta.canonical, PUBLIC_SITE_URL + "/rentals") && directoryMeta.description, "Directory has a canonical and description");
const robots = await get("/robots.txt"); verify(robots.response.ok && robots.text.includes(`Sitemap: ${PUBLIC_SITE_URL}/sitemap.xml`), "Robots links to the sitemap");
const sitemap = await get("/sitemap.xml"); verify(sitemap.response.ok && sitemap.response.headers.get("content-type")?.includes("xml"), "Sitemap is served as XML");
for (const [name, file] of [["robots", robots], ["sitemap", sitemap]]) {
  verify(file.response.headers.get("cache-control") === "public, max-age=0, must-revalidate", "Public revalidation headers for " + name);
  verify(!["set-cookie", "vary", "pragma", "expires"].some(header => file.response.headers.has(header)), "No session/HTML negotiation headers on " + name);
}
const urls = [...sitemap.text.matchAll(/<loc>(.*?)<\/loc>/g)].map(match => new URL(match[1].replaceAll("&amp;", "&")));
verify(urls.length >= 5 && urls.every(url => url.origin === publicOrigin && !url.search), "Sitemap contains only canonical public URLs");
verify(urls.every(url => !url.pathname.startsWith("/api/") && !url.pathname.includes("demo-")), "Private API records and examples are excluded");
const textSitemap = await get("/sitemap.txt");
verify(textSitemap.response.ok && textSitemap.response.headers.get("content-type")?.startsWith("text/plain"), "Text sitemap fallback is readable");
const textUrls = textSitemap.text.trim().split("\n").map(line => new URL(line));
verify(textUrls.length >= 5 && textUrls.every(url => url.origin === publicOrigin && !url.search && !url.pathname.startsWith("/api/") && !url.pathname.includes("demo-")), "Text fallback contains only canonical public URLs");
verify(new Set(textUrls.map(url => url.href)).size === textUrls.length, "Text fallback has no duplicate URLs");
verify(textSitemap.response.headers.get("cache-control") === "public, max-age=0, must-revalidate" && !textSitemap.response.headers.has("set-cookie"), "Text fallback revalidates publicly without cookies");
const properties = urls.filter(url => /^\/rentals\/[^/]+\/[^/]+$/.test(url.pathname)).slice(0, 5);
for (const url of properties) {
  const { response, text } = await get(url.pathname), meta = metadata(text);
  verify(response.ok && canonicalMatches(meta.canonical, url.href), "Property page and canonical: " + url.pathname);
  verify(meta.title && meta.description && meta.tags.some(tag => tag.property === "og:title") && meta.tags.some(tag => tag.name === "twitter:card"), "Property has search/social metadata in its head");
  verify(!response.headers.get("x-robots-tag")?.includes("noindex") && !meta.tags.some(tag => tag.name === "robots" && tag.content?.includes("noindex")), "Available property is indexable");
  verify(text.includes('type="application/ld+json"') && text.includes("Ask about this place"), "Property includes breadcrumbs and an inquiry link");
  if (meta.image) {
    const image = new URL(meta.image); verify(image.origin === publicOrigin && /^\/api\/media\/[a-f0-9-]{36}$/.test(image.pathname), "Preview uses a public property photo");
    const photo = await get(image.pathname, "HEAD"); verify(photo.response.ok && photo.response.headers.get("content-type")?.startsWith("image/"), "Preview photo responds without sign-in");
  }
}
const location = urls.find(url => url.pathname.startsWith("/places/"));
if (location) { const page = await get(location.pathname); verify(page.response.ok && canonicalMatches(metadata(page.text).canonical, location.href), "A populated location page is readable"); }
const account = await get("/?view=rentals"); verify(account.response.headers.get("x-robots-tag")?.includes("noindex"), "Private account view carries noindex");
console.log(`PASS: ${checks} read-only checks at ${base.origin}; ${properties.length} public properties sampled.`);
if (!properties.length) console.log("No currently available properties to sample. Local lifecycle checks cover property pages with fictional records.");
console.log("This checks technical readiness. It does not prove Google indexing, rankings or inquiries.");
