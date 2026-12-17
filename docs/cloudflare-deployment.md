# Free public beta deployment

Use **Cloudflare Workers Free + D1 Free** for the app and rental data, and **Supabase Free** for Google sign-in and private photos. Keep the separate Malapit organization on Free. This environment starts with new data; it does not copy accounts or submissions from the original hosted site.

Do not activate Cloudflare R2, Zero Trust checkout, a paid Workers plan, Supabase Pro, paid branches, or paid add-ons for this pilot. The local photo emulator does not need an R2 subscription.

## Current public beta deployment

Version 0.5.0 is deployed at https://malapit.pages.dev/ as the public website and installable app address. Pages uses a service binding to the existing `malapit` Worker; the same Worker retains all encrypted secrets, D1 records, Supabase photos and the five-minute schedule. The viewing feature adds D1 migrations 0013 and 0014. No account migration or paid plan is needed. See [release notes](releases/0.5.0.md).

`deploy/pages/wrangler.jsonc` defines the Pages production binding. Preview deployments have no service binding and their hostnames return 404. Every production request forwards to the existing app with its original URL, cookies, method, body and headers. All authorization and same-origin checks remain in the main app. Pages holds no secrets or database binding.

After the Pages project exists, deploy with:

```sh
npm run deploy:pages
```

The helper stages the small Pages entry in a temporary directory outside Vinext's generated config tree, bundles it with Wrangler, deploys to the `main` production branch, and removes only that temporary directory. It preserves the main app's generated deployment configuration. Deploy main app changes with the existing `npm run deploy` workflow; redeploy the Pages entry when its handler or public origin changes.

Supabase's Site URL must be `https://malapit.pages.dev`, with its exact `/auth/callback` return URL allowed. Keep both earlier Workers callback URLs during the transition. Google's OAuth callback remains on Supabase. Only Site URL and redirect allow-list should change; do not replace the complete auth config.

Both earlier Workers addresses redirect public pages to Pages. Old sign-in links land on the intended Pages screen; users start Google sign-in from there so the normal cross-site protections remain active. API calls, existing callbacks, sign-out and loaded assets keep their original host and security checks for already-open tabs. The `malapit-test` compatibility Worker remains in `wrangler.legacy.jsonc`; deploy it separately after changes to shared address routing. It has no database, secrets or Cron trigger.

Host-only login cookies and notification permission do not transfer between addresses. Users sign in and enable notifications again on Pages; existing installations should be replaced from the new address. No push subscriptions existed before the Pages switch. Do not recreate or rename the existing internal D1 database `malapit-test-db`.

The dated entries below record earlier setup steps.

As of November 12, 2026, [Malapit](https://malapit-test.malapit-ph.workers.dev/) is deployed. Google Auth Platform shows External / In production, with the live homepage, privacy and terms links saved. The owner's actual Google login and explicit reviewer UUID are verified. An owner photo upload loaded successfully, was blocked for a signed-out visitor, and was removed afterward; no test listing was published. The privacy and terms routes return HTTP 200.

A fresh second-account submission/review workflow and installation on a physical Android phone still need manual testing. Local lifecycle checks cover listing approval and ownership rules; they do not replace these remaining live checks.

The November 16 My Rentals release adds private units and owner–renter connections to the same app. It uses the existing D1 database and Supabase Auth, with no new subscription, photo bucket, payment provider or notification service. Apply `0002_supreme_scarlet_spider.sql` before publishing its Worker. The migration adds three private-rental tables and atomic state/limit/history triggers; it does not copy public listings into private records.

The November 17 release adds monthly rent bills using the same services. Apply `0003_strong_jane_foster.sql` before publishing the matching Worker. It adds `rental_bills` and `rental_bill_events`, with database constraints for accepted parties, overlapping periods, duplicate months, immutable amounts, corrections and limits. No credentials, provider subscriptions or scheduled jobs are added.

The next November 17 release adds owner-confirmed payment records. Apply `0004_odd_quasar.sql` before its matching Worker. It adds `rental_payments` and `rental_payment_events`, with atomic balance, role, transition, reference-review and history checks. No payment provider, proof upload, storage subscription or scheduled job is added. The `/guide` walkthrough is a static MP4 with captions and a transcript, using fictional local data.

The workload update adds optional full-calendar-month bills and private action lists. Apply `0005_bouncy_satana.sql` and `0006_automatic_billing_rules.sql` before publishing its Worker. They add schedule records, bill source, immutable consent/history rules and a pending-payment index. Existing connections remain opted out. The same Worker gains the `*/5 * * * *` Cron trigger; no new service, subscription, secret or storage bucket is added.


## 1. Prepare Cloudflare

```sh
npm ci
npx wrangler login
npx wrangler whoami
```

Finish the browser approval promptly. If the local callback expires or refuses the connection, restart login. Never paste account tokens into GitHub or this guide.

The repository already identifies the dedicated `malapit-test-db` D1 database. If setting up another environment, create a new database and update `wrangler.jsonc`:

```sh
npx wrangler d1 create malapit-test-db
npm run deploy:check
```

Keep `AUTH_MODE` set to `supabase`. Production has no R2 binding. Confirm the account's Workers plan is Free before deployment.

## 2. Prepare Supabase Free

Use the existing project in the **Malapit** organization, not a project in another organization. Confirm its plan is Free. If a connector reports a permission error, check the organization's authorized apps first. When Malapit is already authorized but the connector still lists another organization, use the signed-in dashboard rather than repeatedly reconnecting or creating duplicate projects.

Create a **private** Storage bucket named `malapit-photos`, with:

- Public access disabled.
- Maximum file size: **409600 bytes** (400 KiB).
- Allowed MIME type: **image/jpeg**.
- No anonymous or authenticated client upload, download, update, or delete policies.

The Worker uses a server secret key to access the bucket. Browsers receive only application photo paths. Owners and the reviewer can view unpublished photos; everyone else can view them only while a referenced listing is published and its availability is current.

In Authentication, configure Google using the official [Google sign-in guide](https://supabase.com/docs/guides/auth/social-login/auth-google). The Google OAuth client needs the callback shown by Supabase, normally `https://<project-ref>.supabase.co/auth/v1/callback`. Keep its client secret inside the provider settings. Configure the OAuth consent screen for the intended testers or public users; Google's testing restrictions apply until its publishing requirements are met.

Use Google sign-in for this pilot. Supabase's default email service has [testing restrictions](https://supabase.com/docs/guides/auth/rate-limits) and is not a public email signup service. Disable unused providers and anonymous sign-in.

## 3. Deploy and connect runtime secrets

```sh
npm run deploy
```

The command builds, applies pending D1 migrations, and publishes the Worker and static assets. Save the returned HTTPS `workers.dev` URL. Before provider configuration is complete, visitors can browse; account actions remain unavailable.

In Supabase Authentication URL Configuration, set that URL as the Site URL and allow its exact `/auth/callback` URL. The app adds a same-site `return_to` query parameter for navigation. Follow Supabase's redirect matching rules and verify callbacks for both saved homes and owner management; avoid a broad wildcard covering other hosts.

Get the project's API URL, publishable key, and a modern server **secret key** from Supabase's API settings. Store them only in Cloudflare runtime secrets:

```sh
npx wrangler secret put SUPABASE_URL --config wrangler.jsonc
npx wrangler secret put SUPABASE_PUBLISHABLE_KEY --config wrangler.jsonc
npx wrangler secret put SUPABASE_SECRET_KEY --config wrangler.jsonc
```

Use the `sb_secret_...` key only on the server. Do not put it in browser code, a `VITE_`/`NEXT_PUBLIC_` variable, source files, build artifacts, logs, or GitHub. The Google client secret is separate and stays in Supabase's Google provider settings.

Sign in to Malapit with the owner's Google account. Find its UUID under Supabase Authentication → Users, then configure that exact UUID as the reviewer:

```sh
npx wrangler secret put ADMIN_USER_IDS --config wrangler.jsonc
```

For multiple reviewers, use comma-separated UUIDs. The first visitor does not become an administrator. An email address or editable profile name cannot grant review access.

## 4. Verify before inviting testers

- Signed out: map and sample homes load; saving, submitting, and messaging require sign-in.
- Complete real Google sign-in, reload saved homes, then sign out. Verify this on an Android device too.
- Only configured reviewer UUIDs can open the review queue.
- A second account can upload photos and submit a fictional property. Submission remains private until reviewed.
- An unrelated account cannot open its pending photo URL or read its inquiries. After approval, published photos are visible publicly.
- Confirm owner replies, approximate locations, availability expiry, pause, rent, withdrawal, and resubmission.
- In My Rentals, add a private unit, check monthly rent and dates, and invite a renter’s Google sign-in email. The renter reviews and accepts in their own account; share the copyable link manually if needed. No invitation email is sent.
- Check that an unrelated account cannot open the invitation or rental record. Close the connection and confirm that the original parties keep their own history while a replacement renter cannot see it. Listing reviewers have no private-rental access bypass.
- Create a monthly rent bill inside an open accepted connection. Check the amount, covered dates, due date and note from the renter account. A second current bill for the same month or an overlapping period must be blocked. Cancel for correction, then verify that the original is retained and excluded from the month's billed total. Closing a connection must stop new bills while preserving existing records.
- After a direct payment, report a partial amount from the renter account. Pending must leave the confirmed balance unchanged. The owner checks their original records and confirms or requests a correction with a reason. Check both accounts see the same resulting balance. Only the owner may record received cash or reverse a confirmed record, and every correction keeps its reason and history. No money moves through these actions.
- Open `/guide`, play the video, check the audio/captions and confirm the download works on a phone. The video uses demonstration data; it must never contain live rental records or credentials.
- Check the reviewer usage panel and provider dashboards. App counters do not measure the entire account's traffic or bill.
- Withdraw test listings and remove unused uploads before inviting real owners. Built-in example homes remain clearly fictional.

## Pilot limits and cleanup

The server and database enforce:

- **30 managed properties** in total, including pending, paused, and correction listings. Rented and withdrawn listings release a place; reopening them needs free capacity.
- **5 photos per property**, automatically resized in the browser to JPEG, at most 1600 pixels on either side and 400 KiB each.
- **250 stored/reserved photos and 100 MiB reserved photo bytes** across the pilot. All uploads count, including unused or uncertain uploads.
- **10 upload attempts per owner per Philippine calendar day**. Deleting an upload does not reset the daily limit.

Each external upload reserves capacity in D1 first. Failed uploads retain that reservation because the storage result may be uncertain. Cancelling a form removes its new unused photos when deletion succeeds. A photo referenced by any listing cannot be deleted through the upload API.

The reviewer can withdraw unsuitable listings to release property places. Withdrawal preserves the record and photos. There is no automatic retention job yet. To recover abandoned or failed uploads, inspect their D1 records and corresponding Storage objects, confirm they are unreferenced, remove the objects through Supabase Storage, and release the D1 reservations only after deletion is confirmed. Never delete `storage.objects` rows directly.

These limits reduce storage use. They do not cap bandwidth or replace provider quotas. Heavy browsing can still exhaust the free transfer/request allowance, causing the test site to become unavailable. Keep both organizations/accounts on Free; do not upgrade automatically to keep a busy test online.

## Private rental records

My Rentals has separate database limits: 100 active units across the test, 30 per owner, and 30 invitations per owner per Philippine day. Archiving a vacant unit releases an active-unit place. An accepted connection or unexpired pending invitation prevents unit edits and archiving. A seven-day invitation must match the current email returned by Supabase Auth; accepted records are thereafter tied to the original renter’s account ID.

Rental data is returned with private, no-store responses. No public route, listing review role, or guessable invite link grants access. There is no email/SMS delivery, payment collection, lease signing or automatic deletion in this release. Balances use owner-confirmed records and do not independently verify an external transfer.

Rent bills allow 10,000 historical records across the test and 60 creations per owner per Philippine day. Cancelled bills still count. Only accepted open connections can receive new bills. A correction retains the original and the owner's reason; bill totals exclude cancelled records. Due-date labels are not payment confirmation. Owners can still create bills manually. The optional schedule starts only after an owner reviews and enables future full calendar months on that connection. Partial periods stay manual. Closing the connection stops it, and cancelling an automatic bill pauses future creation. Missed months and errors need review. No automatic charge is configured.

Payments allow 20,000 historical records and 30 creations per person per Philippine day, including cancelled/rejected/reversed entries. One pending report per bill is allowed. Pending reports do not reduce the remaining balance. Confirmation and owner-recorded receipts atomically recheck the remaining amount. A repeated confirmed reference for that owner and method needs a manual explanation; this is a review flag, not a fraud finding, and only the owner receives the cross-bill flag. Amounts, parties and original details cannot be edited. Cancellation, correction requests and reversals need reasons. A bill with a pending or confirmed payment cannot be cancelled. Closing a connection preserves payment settlement on already-issued bills for the original parties. No proof-photo bucket or new secret is required.

For a privacy request, verify the requester’s account and identify their owned units, connections, bills, payment records and history in `rental_units`, `rental_connections`, `rental_events`, `rental_bills`, `rental_bill_events`, `rental_payments`, `rental_payment_events` and `rental_bill_schedules`. A shared record can also contain another party’s information. Review the minimum data needed, explain any reason for retention, and provide a requester-scoped copy or approved removal/de-identification through the manual support process. There is no in-app support access or automatic deletion job. Do not use listing-review privileges as permission to inspect private rental data. Keep support exports and any database work outside the public repository.

## Automatic bill operations

The Worker checks due schedules and notification jobs every five minutes. Each run reads at most eight billing schedules, leaving room for notification cleanup, due reminders and up to six push deliveries under the Free invocation limits. Successful creation and schedule advancement are atomic. At the test's 100-active-unit limit, a normal month-start billing backlog needs up to thirteen runs. Check the Cloudflare Cron event outcomes and D1 quotas if bills are missing; free quotas or CPU limits can interrupt the job. A later run does not silently create bills for a missed month. Cron configuration changes may take up to 15 minutes to propagate.

Use the local workload smoke test to exercise the actual built scheduled handler with fictional data. Its separate runner omits assets only to avoid the installed Wrangler version's local Cron dispatch bug. Do not add a public scheduler URL or invoke local test endpoints on production. Deployed Cron invokes the scheduled handler directly. Logs contain aggregate counts only, without renter details.

The owner review queue and renter due list return private, no-store responses scoped to the original account. A bill link requires sign-in and does not grant access by itself. The quick form reuses only a confirmed method from that connection, never a reference. Copied messages are shared manually.

## Provider limits

Checked November 12, 2026:

- Workers Free: 100,000 requests/day, 10 ms CPU/request. A successful local build does not prove deployed requests fit that CPU budget.
- D1 Free: 5 million rows read/day, 100,000 rows written/day, and 5 GB total storage. Requests fail when free quotas are exhausted.
- Supabase Free: 50,000 monthly active users, 500 MB database, 1 GB file storage, 5 GB egress, and 5 GB cached egress. Free projects may pause after one week of inactivity. A paused project stops sign-in and photos: restore it from the Supabase dashboard. `GET /auth/health` returns 503 when Supabase sign-in does not respond, and the **Check sign-in** GitHub workflow tests it every 30 minutes. GitHub emails failures according to the notification settings of the account that last edited its schedule. GitHub disables scheduled workflows in public repositories after 60 days without repository activity. The Worker also checks photo storage hourly; this may not prevent a pause. Free quota restrictions can interrupt the pilot.

Scheduler references: [Cron triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/), [D1 limits](https://developers.cloudflare.com/d1/platform/limits/), [D1 transactions](https://developers.cloudflare.com/d1/worker-api/d1-database/), and [local assets/Cron issue](https://github.com/cloudflare/workers-sdk/issues/9882).

Sources: [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/), [Supabase pricing](https://supabase.com/pricing), [Supabase billing FAQ](https://supabase.com/docs/guides/platform/billing-faq).

## Updates and recovery

Push normal commits to `main`; GitHub Actions checks the source. Run `npm run deploy` from a trusted machine after checks pass. Automatic deployments are not enabled. Cloudflare secrets stay outside GitHub.

Keep migrations append-only. Back up the database before destructive changes. A Worker rollback does not reverse a database migration or restore deleted photos. Supabase and D1 backups/retention are separate responsibilities.
