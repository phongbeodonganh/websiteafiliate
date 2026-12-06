# Integration dashboard plan

## M0 repository findings

- Next.js 16 App Router serves a client-side `/admin` workspace and authenticated `/api/v1/cms` handlers. `getAuthUser` validates the session against MongoDB. MongoDB/Mongoose backs the current settings, subscribers, and Insights cache.
- Resend sends Insider confirmations, welcome messages, and scheduled digests. Its signed webhook processes `email.opened`. The repository has no inbound email or forwarding handler and no programmatic DNS management. Cloudflare R2 storage is independent of DNS provisioning.
- The root layout reads the GA4 Measurement ID and Google verification tag from site settings. GA4 and Search Console reports use a separate service account, GA4 property ID, and Search Console property URL. Insights has a six-hour MongoDB cache. No GTM container or consent gate is configured.
- Request-specific CSP nonces already make the root layout dynamic. Article HTML has an explicit shared HTTP cache override that must be removed for fresh integration settings. Keep the existing article data cache. The deployment uses a standalone Next.js bundle and PM2. Vitest uses isolated MongoDB and supports provider mocks.
- Legacy configuration includes `RESEND_API`, `RESEND_WEBHOOK_SECRET`, `EMAIL_FROM`, `EMAIL_REPLY_TO`, `EMAIL_SITE_NAME`, and the historical token-signing fallback to `RESEND_API`. Google uses `GOOGLE_SERVICE_ACCOUNT_JSON`, `GA4_PROPERTY_ID`, `GSC_SITE_URL`, `googleAnalyticsId`, and `googleSiteVerification`. The cron secret, token-signing secret, scheduling controls, public URL and database/authentication settings serve application infrastructure. There is no tracked `.env.example`.

## Design and milestones

1. M1 stores one Mongoose document per integration. Include enabled state, structured fields, AES-256-GCM encrypted credentials, revisions, validation and provisioning status, timestamps, and sanitized errors. Use fresh database reads, admin-only handlers, explicit response projection and optimistic concurrency. Keep the master key outside MongoDB.
2. M2 moves Resend email and the open-event webhook to runtime settings. Use the official Resend and Cloudflare APIs. Separate credential validation, DNS preview and confirmation, and verification. Use a short database lease, revision-bound previews, add-only DNS writes and a record ledger. Resolve conflicting DNS manually before retrying.
3. M3 keeps public verification in the HTML head and the nonce-protected GA4 snippet. Use Cloudflare TXT provisioning for Domain properties and let Google confirm ownership. Secure reporting credentials per provider and key Insights cache entries to configuration revisions.
4. M4 adds admin navigation and forms in the existing slate/amber workspace. Use existing notifications and show the DNS preview as a record table, with explicit confirmation and fresh status.
5. M5 adds an explicit, idempotent importer before deployment cutover. Import old site settings and environment values without overwriting database-managed integrations or printing credentials. Document legacy linker signing continuity and deployment sequencing.
6. M6 runs mocked provider, persistence, auth, rendering and migration tests, plus lint, typecheck and production build. Live provider acceptance is a separate operator check.

## Acceptance

A fresh database renders the site with integrations off. Admins can configure, validate, provision and disable each existing integration. Public HTML and server flows consume database state at runtime. Encrypted credentials stay server-side. Concurrent changes and DNS drift invalidate approvals, retries preserve unrelated records, and cutover preserves configured email and reporting behavior.
