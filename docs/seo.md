# Public rental discovery

Public browsing starts at https://malapit.pages.dev/rentals. The map footer links to this directory. It provides server-rendered links to each currently available listing and its populated city and neighborhood pages.

## What is published

- A property has one canonical URL: `/rentals/<stable-id>/<title-slug>`. An earlier title slug redirects permanently to the current title. The map's normal View details action still opens its dialog; its underlying link can open the public page in another tab. Copying a real property's link now uses the canonical public page.
- Property HTML includes photos, public location, rent and price basis, fees, deposit, advance, available-from date, lease terms, amenities and the lister's last confirmation. Unknown floor area stays omitted. The inquiry button opens the existing listing conversation flow, with sign-in when necessary.
- `/places/<city>` and `/places/<city>/<neighborhood>` are generated from actual available listings. There are no generated empty barangay pages, invented inventory counts, keyword-volume claims, or mass-produced local advice.
- Titles, descriptions, canonicals, Open Graph and Twitter previews are specific to the property/location. A property preview references its existing public photo endpoint. Breadcrumb structured data describes the actual visible hierarchy; no review ratings or search-result enhancements are promised.
- `/sitemap.xml` is generated from current public inventory. `/robots.txt` advertises that sitemap and keeps private API paths out of crawling while permitting public property photos.

Public pages use a field allowlist after the same public-location redaction and availability checks as the map. They do not use owner-only `findVisibleListing`, private rental units, invoices, inquiries or promotion orders. Account IDs, reviewer notes and owner email are excluded from page props and structured data. Approximate addresses and coordinates stay redacted, including inside streamed server-component data.

Pending, paused, rented, withdrawn, stale, unknown-confirmation and fictional listings return 404 on these public routes, including for signed-in owners. Empty former location pages also return 404. Error responses and root query/account views send `X-Robots-Tag: noindex, follow`; the homepage also emits the corresponding robots metadata for query URLs. These are indexing instructions, not access controls; existing session and authorization rules still protect private records.

There is no shared HTML or inventory cache. A pause, acceptance/rented change or 14-day expiry takes effect on the next page/sitemap/photo request. The exact `/sitemap.xml`, `/sitemap.txt` and `/robots.txt` GET/HEAD routes render anonymously before session handling; they use public `max-age=0, must-revalidate` headers, explicit UTF-8 types, and no cookies or HTML/RSC `Vary` headers. Other routes retain their existing authentication and private caching rules. Crawler-file errors preserve their HTTP error status and use `no-store`. Social services and search engines can retain their own older copies until they recrawl; the privacy notice explains this. Do not include private addresses in descriptions or photographs when choosing an approximate location.

Sponsored placement is still limited to matching map searches under the existing promotion rules. These directory and location pages use ordinary listing order. A Malapit promotion does not buy Google rankings.

## Free checks

```sh
npm run check
npm test
npm run build
node scripts/public-rentals-smoke-test.mjs
npm run seo:check
```

The smoke test starts a new loopback-only Worker on port 5196 with its own D1 and local photo bucket, creates fictional properties through the normal APIs, checks HTML/previews/canonicals/privacy and state changes, then deletes only its own temporary test directory. It never writes production data or sends a payment, message to a real account, or push alert.

`seo:check` is a read-only check of the live homepage, directory, sitemap, robots and up to five public properties. It makes a small bounded number of HTTP requests, requires no key or paid service, and does not submit anything to Google. It can run against a loopback preview with `npm run seo:check -- http://127.0.0.1:5188`.

For a performance report, use Chrome's built-in Lighthouse panel on a public property page. Lighthouse is a technical diagnostic; its score does not measure rankings or renter demand. No paid keyword API, rank tracker, analytics service or new hosting plan is installed.

## Google Search Console ownership and sitemap

1. Sign in at https://search.google.com/search-console with the account that should own Malapit's search reports.
2. Add the **URL prefix** `https://malapit.pages.dev/`. A Domain property needs control of the parent domain's DNS, which we do not have for `pages.dev`.
3. Choose an offered ownership-verification method. For the HTML-file method, add Google's supplied file to `public/`, publish, and finish verification. For the HTML-tag method, add the exact supplied verification value to the site's metadata and publish before verifying. Neither method needs a paid domain or plan. Ownership is not assumed merely because the app uses Google sign-in.
4. Submit `https://malapit.pages.dev/sitemap.xml` in Sitemaps.
5. Inspect a current property URL and check the rendered page. Review indexed pages, search queries and clicks after Google processes the site.

Completed on December 2, 2026: the URL-prefix property `https://malapit.pages.dev/` is verified in the operator’s existing Google account, `casulwendell12@gmail.com`. Search Console Settings shows “You are a verified owner.” The Google-supplied file, `public/googledb4e852cf58b9a5a.html`, is deployed and was checked for an exact HTTP 200 response at the public site. The sitemap `https://malapit.pages.dev/sitemap.xml` was submitted, and Google displayed “Sitemap submitted successfully.” Search reports are still processing; submission is not proof that every page is indexed. Keep the verification file in future deployments. Publishing a sitemap helps discovery but does not guarantee indexing or a ranking.

## What to measure next

Start with Search Console's actual queries and clicks. Combine that with real inquiries and completed viewings before expanding to more areas. Source-attributed inquiries and sponsored impression/click tracking are future work; the promotion's current inquiry count covers all sources during its period. Do not present that count as Google or sponsored conversions.

## A submission receipt is not a successful read

After submitting, dismiss the receipt and check the actual Sitemaps table. Record **Success**, the sitemap type and discovered-page count; do not report a submission notification as proof that Google read the file.

For `Couldn't fetch`, inspect the exact sitemap URL with Search Console's live URL test. Check Crawl allowed, Page fetch, the fetched source and the HTTP response/content type. A sitemap is XML, so do not request that the sitemap itself appear as an indexed search result. Validate its XML and robots rules separately, fix any reproducible serving issue, then resubmit and check the read result again.

On December 2 the report showed `Couldn't fetch`, while Google's live inspection fetched the exact eight-URL XML with HTTP 200 and content type `application/xml`. Local XML parsing, Googlebot-style requests and gzip requests also passed. The public crawler endpoints were then separated from session handling to remove unnecessary private/session headers. This does not establish those headers as the cause of Google's earlier fetch failure; the report's actual read status must still be checked after resubmission.

The optional `/sitemap.txt` fallback is Google’s supported plain-text format: one absolute UTF-8 URL per line. It uses the same live public-inventory helper as XML and omits the same private, expired and fictional records. It is not a build-time copy. Its existence and a successful submission receipt do not establish a successful Google read.

Latest December 2 diagnosis: both files are submitted, but the Sitemaps report still shows `Unknown`, `Couldn't fetch` and zero discovered pages. Google's live test successfully fetched the complete XML, also reported the text sitemap as available, and reported `/rentals` as available/can be indexed. Google Public DNS resolved IPv4 and IPv6 normally. Bounded, sanitized Worker log observation recorded successful diagnostic probes; no autonomous sitemap-reader request was observed during those short windows. This cannot prove that no earlier attempt occurred, or rule out a failure before a request reaches the Worker.

Google Search Central community experts describe [this same combination of a successful live test and a `Couldn't fetch` report](https://support.google.com/webmasters/thread/466845061/sitemap-shows-%E2%80%9Ccouldn%E2%80%99t-fetch%E2%80%9D-despite-successful-200-ok-live-test?hl=en-AU): the message can appear before Google's separate sitemap processor has fetched the file. That is the likely remaining explanation here, not a confirmed internal Google status. Do not keep changing valid files or repeatedly resubmitting them to clear the label. Leave the submissions and crawlable internal links in place, and check the actual read status when Google next processes them. There is no guaranteed processing or indexing deadline. No indexing request was submitted for the sitemap files or rental directory during this diagnosis.

The server hardening passed 200 automated tests, 90 isolated local integration checks, and live HTTP checks. These demonstrate serving and privacy behavior, not successful ingestion by Google's sitemap processor. The report must not be described as fixed or successfully read until it actually shows Success.
