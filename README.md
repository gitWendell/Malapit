# Malapit

Public beta **0.5.0**, released December 1, 2026. [Open Malapit](https://malapit.pages.dev/) · [Release notes](docs/releases/0.5.0.md). Published listings appear by default; fictional examples require an explicit preview.

A map-based rental marketplace for the Philippines. Renters can browse nearby homes and compare prices. Owners can submit properties, place map pins, upload photos, and manage inquiries. The same account also opens **My Rentals**, a private area for units and accepted owner–renter connections.

[Open Malapit](https://malapit.pages.dev/). Public browsing and Google sign-up are enabled. The owner's reviewer access and a real private photo upload have been verified. Read the published [privacy notice](https://malapit.pages.dev/privacy) and [terms of use](https://malapit.pages.dev/terms). A fresh second-account workflow and installation on a physical Android phone still need manual testing.

This public beta uses **Cloudflare Pages + Workers Free + D1 Free**, with **Supabase Free** for Google sign-in and private photos. It has separate data from the original hosted site. Deployment and provider setup are separate steps; working local tests do not mean live account access is configured.

## Features

- Public property pages with individual sharing previews, available city/neighborhood pages, a live sitemap and free SEO checks. See [public rental discovery](docs/seo.md).
- Optional ₱199 sponsored search placement for seven days, clear Sponsored labels, up to two rotating matching cards, and unchanged organic filtering and price sorting.
- Private promotion orders, separate from rent: owner transfer reports, operator receipt checks, fixed periods, correction history and full-refund records. Sales start closed until the first configured operator adds receiving details and opens orders.
- OpenStreetMap with linked property cards and price pins, city search, budget and home filters.
- Public browsing, account-owned saved homes, and two-way inquiry conversations with dated follow-ups and preserved earlier replies.
- Clear next steps in each inquiry: optional viewing, agreed rental details, acceptance and the current rent bill.
- Private viewing requests with Philippine times, recipient confirmation, rescheduling, cancellation and history. Confirmed appointments cannot overlap for either person; marking a listing rented or withdrawn cancels outstanding viewings.
- Four-step property submission with map placement and up to five automatically compressed photos.
- Clearable price and cost fields, province/city/barangay pickers, and a draggable or tappable property pin. Numeric coordinates are kept out of the form. The bundled PSA place names and approximate map hints are documented in [listing address data](docs/listing-location-data.md).
- Administrator review, corrections, owner edits, pause, rented and withdrawn states.
- Availability reminders and hiding listings after 14 days without confirmation.
- Approximate-location redaction in the public API and private unpublished photos.
- Phone navigation and Android home-screen installation as a web app.
- Private units with monthly rent, due day and rental dates; seven-day invitations matched to the renter’s current verified sign-in email.
- Owner and renter review, accept/decline, revoke and close connections, with fixed shared details and a dated history. Vacant units can be edited, archived and restored.
- Monthly rent bills with explicit covered dates, exact peso amounts, due dates, private notes and correction history. Owner and renter see the same records, with monthly totals and due-date labels.
- Renter payment reports, owner receipt confirmation, partial balances, cash records and dated corrections. Pending reports stay separate from confirmed amounts.
- Optional monthly bill creation after owner review, with pause controls and manual handling for partial months.
- A private owner review list across units, renter payment shortcuts, and copyable bill messages with private links.
- Monthly owner reports in My Rentals → Reports, with per-unit balances, a unit filter and complete CSV downloads for the unit summary, bills and payment history. Totals use current records grouped by the bill's billing month; pending reports and cancelled bills are kept separate from confirmed credits.
- Owner payment setup for GCash, Maya, bank details, receiving QR images, cash and other agreed methods. Private unpaid bills show copyable account details and downloadable QR images. Reports preserve the selected receiving details and await owner confirmation. See [direct owner payments](docs/direct-owner-payments.md).
- Earlier provider test receipts remain private. New HitPay sandbox requests are retired; normal payment screens use the owner’s receiving details.
- A phone-friendly [video and written guide](https://malapit.pages.dev/guide), using fictional local demonstration data and English narration.

The 18 sample homes are fictional and labeled. They are separate from submitted listings. Sample inquiries do not contact anyone externally. Inquiry conversations keep the original question and earlier lister reply, then append follow-up messages from the renter, lister or existing reviewer. Replies update while a conversation is open. The notification bell shows messages, rental invitations, bills and payment updates. Optional browser/Android push needs permission; email and SMS are not sent. My Rentals invitations and bills appear inside the app; Malapit does not email them. Owners can create bills manually or opt into full-calendar-month bills after reviewing the rent and dates. Owners check their own original records before confirming receipt. Malapit does not collect, hold or transfer money. Owners provide receiving details and confirm their own receipts. Repairs, payment-proof uploads, live payment processing, email/SMS notifications, and automated ownership verification are not implemented.

Renters pay owners in their own bank or wallet app. Malapit does not automatically verify transfers. Integrated provider checkout is not active. Optional browser push is configured separately and must be enabled by each user for their device. Earlier sandbox endpoints no longer create payment requests; existing private test receipts are retained.

The [revenue plan](docs/monetization-options.md) starts with optional sponsored listings. Monthly reports and downloads are now part of the free test. The user-approved promotion offer is ₱199 for seven days when the configured operator opens sales. Owner subscription prices remain ideas to test. Direct rent payment remains available. No subscription or rent transaction charge is added.

Follow-up messaging allows 100 new messages per person per Philippine day and 20,000 stored messages across the free test. The original inquiry and its earlier reply remain stored separately. History loads 30 messages at a time. Messages are appended rather than edited.

Viewing requests are private to the original owner and renter, including for reviewers. They are limited to 20 proposals per person per Philippine day and 5,000 stored proposals across the free beta. The latest 20 appear in appointment history. Rescheduling preserves earlier appointments. Viewings do not reserve a property or create a rental or bill. The owner can skip the viewing and send agreed rental details; accepting still creates the first bill and connects My Rentals.

## Free pilot setup

Follow [the deployment guide](docs/cloudflare-deployment.md) to configure Cloudflare, the separate Malapit Supabase Free project, Google sign-in, private storage, and runtime secrets. **R2 and Cloudflare Access are not required. Do not activate their billing subscriptions.**

Production verifies Supabase session tokens and restricts sign-in to Google. Cookies are secure, HttpOnly, and private. Client identity headers do not authenticate deployed users. `ADMIN_USER_IDS` explicitly names reviewer UUIDs; the first visitor does not become an administrator.

The pilot allows 30 managed properties, five photos per listing, 250 stored/reserved photos, 100 MiB reserved photo storage, and ten upload attempts per person per Philippine day. Photos are JPEG, at most 1600 pixels per side and 400 KiB each. Failed/uncertain uploads keep their storage reservation. These app limits do not cap bandwidth; free provider quotas can interrupt service.

My Rentals separately allows 100 active private units across the test, 30 per owner, and 30 invitations per owner per Philippine day. Units are not public map listings. Listing reviewers have no extra access to private rental records. Accepted access is bound to the renter’s account ID, so a future user of the same email or a replacement renter cannot inherit past records.

Rent bills are limited to 10,000 historical records across the test and 60 creations per owner per Philippine day. Cancelled bills retain their history and still count toward these limits. The database prevents overlapping current covered periods and more than one current bill per connection and billing month. Corrections cancel and replace a bill, preserving the original amount and reason. Cancel a bill only after resolving pending reports and reversing confirmed records with a reason.

Payment records are limited to 20,000 historical entries across the test and 30 creations per person per Philippine day. Cancelled, rejected and reversed entries still count. One pending report is allowed per bill. Database checks prevent confirmation or recording above the current balance and preserve the original amounts, parties, dates, references and action history. Only owner-confirmed records reduce a balance. Reversing a record changes the balance and preserves its history; it does not refund money. Monthly confirmed totals refer to the selected bills, not the date money was received, and are not profit.

Automatic bills are off by default. The owner reviews and enables them per accepted connection for future full calendar months. Partial periods and other rent cycles stay manual. A job checks up to 12 due schedules every five minutes, using at most 49 D1 statements per run to fit the Free plan’s 50-query limit. Existing current bills are preserved; missed months and creation problems need review. Cancelling an automatic bill pauses future creation, and closing a connection stops its schedule. There are no automatic payment deductions. Free provider quotas can interrupt scheduling.

## Run locally

Requires Node.js 22.13 or later.

```sh
npm ci
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run dev -- --port 5187
```

Open `http://localhost:5187`. Local sign-in uses a fictional account and an emulated photo store, with no provider subscription. Local authentication works only in explicit local mode on loopback HTTP. Never deploy `AUTH_MODE=local`.

Local state stays in ignored `.wrangler/` files, separate from remote data and photos.
My Rentals in local mode includes Owner, Renter and Other user links for checking both sides of an invitation. These fictional account switches are absent from the deployed Supabase flow.

## Check the app

```sh
npm run check
npm test
npm run build
npm start -- --port 5188
```

In a second terminal:

```sh
node scripts/smoke-test.mjs
node scripts/inquiry-conversation-smoke-test.mjs
node scripts/rentals-smoke-test.mjs
node scripts/rental-bills-smoke-test.mjs
node scripts/rental-payments-smoke-test.mjs
node scripts/rental-workload-smoke-test.mjs
node scripts/rental-reports-smoke-test.mjs
```

All seven smoke tests are restricted to the built loopback Worker on port 5188. The original test checks authorization, upload validation, private photos, listing review, location privacy, saved homes, inquiries, reports, availability expiry, and listing states. The conversation test checks both parties, preserved replies, reviewer labels, private history, pagination, repeated sends and concurrent retries. The rental test checks private unit ownership, intended-email invitations, concurrent responses, immutable shared details, expired/revoked invitations, past renter privacy, and archive/restore. The billing test checks scoped access, exact amounts, duplicate requests, overlapping dates, totals, concurrent cancellation and immutable correction history. The payment test checks reports, partial balances, owner confirmation, account isolation, repeated references, reversals and concurrent actions. The workload test checks schedules, the built scheduled handler, private review queues, payment defaults and replacement-renter privacy. It uses a temporary loopback runner without assets to work around Wrangler 4.92’s local Cron dispatch bug; production keeps its normal assets configuration. The report test checks owner-only summaries, exact balances, unit filters, pagination, complete CSV downloads and correction history. Each removes only its own temporary records. Never retarget them to a deployed site.

`npm start` uses a separate ignored local config and fictional identities. `npm run deploy` builds and deploys the production configuration. GitHub Actions runs TypeScript checks, automated tests, and a production build; deployment requires the provider setup in the guide.

## Project files

The [rental-management process](docs/rental-management-process-v1.md) describes the full plan. Private units, accepted owner–renter connections, monthly rent bills and owner-confirmed payment records are implemented. Repairs and rent collection remain future work.

- `app/`, `components/`, `lib/`: interface, shared rules, and server routes.
- `db/`, `drizzle/`: D1 schema and append-only migrations.
- `worker/`, `wrangler.jsonc`: Cloudflare entry point and bindings.
- `docs/`: business process, research, deployment guide, and [owner-report details](docs/owner-reports.md).
- `public/tutorial/`: a 14-section animated MP4, captions, chapter index, poster and transcript from fictional local app screens. It includes moving cursor paths, click effects, visible typing, transitions and local Kokoro narration. The guide has chapter jump buttons. See [walkthrough production](docs/walkthrough-production.md) for the script and build steps. No paid recording service or speech API is used.

Keep credentials in Cloudflare runtime secrets or ignored local environment files. Do not commit tokens, `.dev.vars`, database files, uploads, or build output. `.openai/hosting.json` has no original Site identity and is retained for the build integration.

## Android and offline behavior

Open the HTTPS site in Chrome on Android and use **Get app** or **Add to home screen**. This installs a web app; a Google Play release is separate. Check installation and Google sign-in on a physical Android device before launch.

The service worker caches only generic offline help. Account pages, APIs, photos, and external map tiles stay on the network. Reconnect to see current rental information.

## Credits and launch limits

The map uses [OpenStreetMap tiles](https://operations.osmfoundation.org/policies/tiles/) for low-traffic testing, with attribution and no bulk or offline downloading. Choose a suitable map provider before scaling. Photo sources are in `public/homes/sources.json`. The self-hosted Figtree font and its SIL Open Font License are in `public/fonts/`. Third-party licenses remain with their files.

Before a commercial launch, complete the operating and legal review in [the business research](docs/rental-business-research.md), define retention and abandoned-upload cleanup, and operate a real listing review process.


### From an inquiry to rent payments

A real listing owner can choose **Set up rental** in an inquiry. The property address and rent are prefilled; the owner confirms rental dates and the first bill (rent only, up to 31 covered days). The invitation targets the original renter account, without retyping an email. The renter chooses **Review rental → Accept and view bill**. Acceptance atomically connects the private rental, issues the disclosed first bill, and marks the public listing rented. Decline/revoke/expiry do not issue bills. Existing units and invitations remain supported. The listing-to-unit link prevents duplicate private units when a listing gets another renter later; offers and old bills retain their snapshots.

The renter can reopen the bill from the inquiry or **My Rentals → I’m renting → View rent bill**. Payment remains a direct transfer to the owner, followed by a payment report and owner confirmation. This flow does not charge an account, sign a lease, enable online checkout, or include deposits/utilities. Automatic future calendar-month bills still require the owner's existing billing setup.

Local integration check: `node scripts/inquiry-rental-handoff-smoke-test.mjs` with the built local Worker on port 5188. It uses fictional isolated accounts and removes its records.

## Rental notifications

The header bell has private unread updates and links to their exact conversation, rental or bill. Rent reminders run three days before, on the due date, and one and seven days late. Pending reports, settled/cancelled bills and closed rentals suppress reminders. Browser push is opt-in; it uses the existing Worker and native Web Push, with no paid messaging subscription. Signed-out or different accounts cannot resolve private push content. Signing out disconnects that browser. See [notification operations](docs/notifications.md) for limits, configuration and device checks.

`node scripts/notifications-smoke-test.mjs` starts an isolated local Worker on port 5189 and checks the complete listing-to-payment flow, notification privacy, read state, receiving details and device enrollment/opt-out. It removes its own database and uses an intentionally invalid local delivery key so it sends no real push messages.