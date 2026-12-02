// Uses a new local database and local photo bucket. Never points at production.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { unstable_dev } from "wrangler";
import "./sites-env.mjs";

const run = crypto.randomUUID().slice(0, 8), root = path.resolve(`.sites-runtime/public-rentals-${run}`), persist = path.join(root, "state"), configPath = path.join(root, "wrangler.json"), base = "http://127.0.0.1:5196";
mkdirSync(root, { recursive: true });
const built = JSON.parse(readFileSync("dist/server/wrangler.json", "utf8"));
const config = { name: "malapit-public-rentals-check", main: path.resolve("dist/server/index.js"), no_bundle: true, rules: built.rules, compatibility_date: built.compatibility_date, compatibility_flags: built.compatibility_flags, assets: { ...built.assets, directory: path.resolve("dist/client") }, d1_databases: built.d1_databases.map(db => ({ ...db, migrations_dir: path.resolve("drizzle") })), r2_buckets: [{ binding: "LOCAL_PHOTOS", bucket_name: "malapit-public-rentals-check" }], vars: { AUTH_MODE: "local", ADMIN_USER_IDS: "local_seedy" } };
writeFileSync(configPath, JSON.stringify(config));
let worker, checks = 0;
function verify(value, label) { assert(value, label); checks++; }
async function request(p, options = {}) { return fetch(base + p, { ...options, headers: { "User-Agent": "facebookexternalhit/1.1", ...options.headers } }); }
async function api(p, body, account = "renter", method = "POST") {
  const response = await request(p, { method, headers: { Origin: base, Cookie: `__malapit_local_auth=${account}`, ...(body instanceof FormData ? {} : { "Content-Type": "application/json" }) }, ...(body === undefined ? {} : { body: body instanceof FormData ? body : JSON.stringify(body) }) });
  const result = await response.json(); assert(response.ok, p + ": " + JSON.stringify(result)); return result;
}
async function hidden(p, account) {
  const response = await request(p, account ? { headers: { Cookie: `__malapit_local_auth=${account}` } } : {}), html = await response.text();
  verify(response.status === 404, `${p} is a real 404, including for a signed-in owner`);
  verify(response.headers.get("X-Robots-Tag")?.includes("noindex"), "Hidden page has a noindex header");
  verify(!html.includes("SECRET-TEST-ADDRESS") && !html.includes("PRIVATE-REVIEW-NOTE"), "Unavailable HTML cannot reveal private listing data");
}
function sql(command) {
  return execFileSync(process.execPath, ["node_modules/wrangler/bin/wrangler.js", "d1", "execute", "DB", "--local", "--config", configPath, "--persist-to", persist, "--command", command], { stdio: "pipe" });
}
try {
  execFileSync(process.execPath, ["node_modules/wrangler/bin/wrangler.js", "d1", "migrations", "apply", "DB", "--local", "--config", configPath, "--persist-to", persist], { stdio: "pipe" });
  worker = await unstable_dev(path.resolve("dist/server/index.js"), { config: configPath, ip: "127.0.0.1", port: 5196, inspectorPort: 0, local: true, persist: true, persistTo: persist, logLevel: "error", experimental: { disableExperimentalWarning: true, disableDevRegistry: true, watch: false } });
  let response = await request("/rentals"), html = await response.text();
  verify(response.ok && html.includes("Rentals in the Philippines"), "Public directory is server rendered");
  verify(html.includes("No listings currently have confirmed availability"), "An empty directory is honest");
  const form = new FormData(); form.set("file", new Blob([readFileSync("public/homes/home-1.jpg")], { type: "image/jpeg" }), "fictional-rental.jpg");
  const photo = await api("/api/media", form);
  const input = { title: `Fictional Lahug apartment ${run}`, city: "Cebu City", neighborhood: "Lahug", address: "SECRET-TEST-ADDRESS Unit 901, Lahug, Cebu City", lat: 10.333456, lng: 123.901654, type: "Apartment", price: 12000, priceBasis: "entire unit", bedrooms: 1, bathrooms: 1, area: null, description: "Fictional home used only to test public pages in a new local database.", photos: [photo.url], amenities: ["Kitchen", "Wi-Fi"], deposit: 12000, advance: 12000, monthlyFees: 500, utilities: "Metered electricity paid separately", minLease: 6, availableFrom: new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" }), role: "Direct owner", exactLocation: false, authorityConfirmed: true };
  const { id } = await api("/api/listings", input), slug = input.title.toLowerCase().replaceAll(" ", "-"), propertyPath = `/rentals/${id}/${slug}`;
  await hidden(propertyPath); await hidden(propertyPath, "renter");
  await hidden("/rentals/demo-1/example-home");
  verify(!(await (await request("/sitemap.xml")).text()).includes(id), "Pending listing is absent from sitemap");
  await api(`/api/listings/${id}`, { action: "approve" }, "1", "PATCH");
  sql(`UPDATE listings SET review_note='PRIVATE-REVIEW-NOTE' WHERE id='${id}'`);
  response = await request(propertyPath); html = await response.text();
  verify(response.ok, "Published property is available without signing in");
  verify(html.includes(`<h1>${input.title}</h1>`), "Property title is in the initial HTML");
  verify(html.includes("₱12,000") && html.includes("₱500") && html.includes("entire unit"), "Price basis and fees are in the initial HTML");
  verify(!html.includes("SECRET-TEST-ADDRESS") && !html.includes("PRIVATE-REVIEW-NOTE") && !html.includes("local_seedy"), "HTML and RSC data preserve private address/review details");
  verify(!html.includes("10.333456") && !html.includes("123.901654"), "Exact coordinates do not leak into HTML or structured data");
  verify(html.includes("Approximate location") && html.includes("10.333,123.902"), "The disclosed map link uses only the rounded public pin");
  verify(!html.includes("m²"), "Unknown floor area is omitted");
  const head = html.split("</head>")[0];
  verify(head.includes(`rel="canonical" href="https://malapit.pages.dev${propertyPath}"`), "Canonical points to the public property URL");
  verify(head.includes('property="og:title"') && head.includes(input.title), "Facebook gets property-specific metadata before scripts run");
  verify(head.includes(`property="og:image" content="https://malapit.pages.dev${photo.url}"`), "Facebook gets the property's actual public photo");
  verify(head.includes('name="twitter:card" content="summary_large_image"'), "Sharing uses a large photo preview");
  const browserHtml = await (await request(propertyPath, { headers: { "User-Agent": "Mozilla/5.0 Chrome/145.0" } })).text();
  verify(browserHtml.split("</head>")[0].includes('name="description"'), "Browser requests also receive metadata in the initial head");
  verify(html.includes('type="application/ld+json"') && html.includes("BreadcrumbList"), "Breadcrumb structured data is present");
  verify(html.includes(`href="/?home=${id}&amp;inquire=1"`), "Inquiry button opens this exact listing");
  verify((await request(photo.url)).status === 200, "The preview photo is publicly accessible while the listing is available");
  verify((await request(propertyPath, { method: "HEAD" })).status === 200, "Property HEAD requests work");
  response = await request(`/rentals/${id}/old-title`, { redirect: "manual" });
  verify(response.status === 308 && response.headers.get("Location") === propertyPath, "An old title permanently redirects to the canonical URL");
  html = await (await request("/rentals")).text(); verify(html.includes(propertyPath) && html.includes("/places/cebu-city"), "Directory links expose properties and cities to crawlers");
  for (const p of ["/places/cebu-city", "/places/cebu-city/lahug"]) {
    response = await request(p); html = await response.text();
    verify(response.ok && html.includes(propertyPath), "Populated location page links to its real property: " + p);
    verify(html.includes(`rel="canonical" href="https://malapit.pages.dev${p}"`), "Location canonical is correct");
  }
  await hidden("/places/nonexistent-city"); await hidden("/places/cebu-city/nonexistent-barangay");
  let sitemap = await (await request("/sitemap.xml")).text();
  verify(sitemap.includes(propertyPath) && sitemap.includes("/places/cebu-city/lahug"), "Sitemap contains available property and populated locations");
  verify(!sitemap.includes("?view=") && !sitemap.includes("demo-") && !sitemap.includes("/api/"), "Sitemap excludes private views, examples and API paths");
  const robots = await (await request("/robots.txt")).text();
  verify(robots.includes("Sitemap: https://malapit.pages.dev/sitemap.xml"), "Robots advertises the canonical sitemap");
  verify(!robots.includes("Disallow: /api/media") && !robots.includes("Disallow: /api/\n"), "Public photo crawling remains allowed");
  for (const p of ["/sitemap.xml", "/sitemap.txt", "/robots.txt"]) {
    for (const account of [undefined, "renter"]) {
      response = await request(p, account ? { headers: { Cookie: `__malapit_local_auth=${account}` } } : {});
      verify(response.ok && response.headers.get("Cache-Control") === "public, max-age=0, must-revalidate", "Crawler file has public revalidation semantics: " + p);
      verify(!["Set-Cookie", "Vary", "Pragma", "Expires"].some(key => response.headers.has(key)), "Crawler file excludes session/HTML headers even for a signed-in browser");
    }
    response = await request(p, { method: "HEAD" }); verify(response.status === 200 && (await response.text()) === "", "Crawler HEAD request has no body");
    response = await request(p, { method: "POST" }); verify(response.status === 405, "Crawler endpoint only accepts reads");
  }
  const textUrls = (await (await request("/sitemap.txt")).text()).trim().split("\n");
  const xmlUrls = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(match => match[1]);
  verify(JSON.stringify(textUrls) === JSON.stringify(xmlUrls), "Text sitemap contains the same current public URLs as XML");
  for (const p of ["/?view=rentals", "/?view=inbox", `/?home=${id}&inquire=1`]) {
    response = await request(p); html = await response.text();
    verify(response.headers.get("X-Robots-Tag")?.includes("noindex") && html.includes('name="robots" content="noindex, follow"'), "Private/modal query URL is noindex: " + p);
  }
  verify((await request("/")).headers.get("X-Robots-Tag") === null, "The public homepage remains indexable");
  await api(`/api/listings/${id}`, { action: "pause" }, "renter", "PATCH");
  await hidden(propertyPath); await hidden(propertyPath, "renter"); await hidden("/places/cebu-city");
  sitemap = await (await request("/sitemap.xml")).text(); verify(!sitemap.includes(id) && !sitemap.includes("/places/cebu-city"), "Pausing removes the listing and empty location from the sitemap immediately");
  verify(!(await (await request("/sitemap.txt")).text()).includes(id), "Pausing also immediately removes the property from the text sitemap");
  verify((await request(photo.url)).status === 404, "Pausing makes the preview photo private again");
  await api(`/api/listings/${id}`, { action: "resubmit" }, "renter", "PATCH"); await api(`/api/listings/${id}`, { action: "approve" }, "1", "PATCH");
  sql(`UPDATE listings SET confirmed_at='${new Date(Date.now() - 15 * 86400000).toISOString()}' WHERE id='${id}'`);
  await hidden(propertyPath); verify(!(await (await request("/sitemap.xml")).text()).includes(id), "Availability expiry also removes sitemap entries");
  await api(`/api/listings/${id}`, { action: "confirm" }, "renter", "PATCH"); verify((await request(propertyPath)).ok, "Reconfirmation restores the public page without deployment");
  await api(`/api/listings/${id}`, { action: "rent" }, "renter", "PATCH"); await hidden(propertyPath); await hidden("/places/cebu-city/lahug");
  console.log(`PASS: ${checks} public SEO, initial HTML, Facebook preview, sitemap, lifecycle and privacy checks.`);
} finally {
  await worker?.stop();
  assert(root.endsWith(`public-rentals-${run}`)); rmSync(root, { recursive: true, force: true });
  console.log("Removed only this run's fictional local database and photos. No production data changed.");
}
