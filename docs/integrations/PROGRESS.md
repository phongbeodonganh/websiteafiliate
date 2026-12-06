# Integration implementation progress

## M0 complete

- Reviewed Mongoose, admin authentication, email, webhooks, Google reporting, CSP, caching, deployment and Vitest. Verified provider API contracts against Resend, Cloudflare and Google documentation.
- Created `PLAN.md`. Serena is active and symbol/reference lookup works. Windows denied RTK execution, so terminal verification uses the underlying executables.
- Next action is M1. Implement the Mongoose model, encrypted credential storage, and validated runtime configuration service.

## M1 and M2 complete

- Added the Mongoose store, AES-256-GCM credentials, fresh reads and revision-bound actions. Typecheck found no errors in this code after a schema typing correction. Existing stale Next.js generated types and a missing installed dependency affected the initial full check. Restored lockfile dependencies.
- Moved Resend sending and the signed open webhook to runtime settings. Added provider validation, zone discovery, DNS previews, approved add-only writes, verification, webhook reuse and a created-record ledger. The existing Insider lifecycle and token suites passed all 10 tests.

## M3 complete

- Moved the Search Console meta tag, GA4 script and Google reporting to the integration store. Google DNS uses the same approval flow, while reporting cache keys include the applicable configuration revisions. Removed the article HTML cache override and the old Google Settings API fields.
- Next action is M4. Connect the existing CMS navigation, forms and notification pipeline. Run the combined implementation checks before migration cutover.

## M4 and M5 complete

- Connected the Integrations tab to admin navigation, the shared CMS fetch and toast handling, and the DNS preview and confirmation flow. Removed duplicate GA4 and Search Console fields from Site Settings.
- Added the idempotent legacy importer, installation guide, and deployment cutover instructions. Isolated MongoDB tests exercise dry run, apply, reruns, and the separate Search Console property used for reporting.
- Next action is M6. Complete the Node.js 22 verification and local browser check, then record the final results.

## M6 complete

- Node.js 22 passed all 592 Vitest tests across 65 files. The eight focused integration tests also passed after extending the migration assertion to exercise the Search Console API property. Both suites used simulated providers and isolated MongoDB.
- TypeScript and the Next.js 16.2.12 production build passed. The Chrome smoke test saved, validated and enabled GA4 in the admin panel, confirmed a single public tag and confirmed that disabling removed it on reload. The local browser intercepted third-party requests.
- Focused ESLint passed. Repository-wide ESLint still reports 134 existing errors. Comparing changed tracked files with HEAD found the same 57 errors at the same source statements and no new errors. Git diff check passed.
- Windows initially blocked RTK in the sandbox. The approved verification ran RTK successfully for typecheck, focused ESLint and Vitest. Project counters increased by 2,389 saved tokens during these checks. The Next wrapper returned an incomplete diagnostic, so the final Node.js 22 build used raw output.
- Next action for deployment is the legacy migration dry run, followed by apply against the intended database and the staging provider checks in `SETUP.md`. No real database migration, live DNS changes, or external provider verification ran during development.

## Optional Resend features

- Receiving and open-event webhooks now depend on their individual settings. Sending-only setup skips receiving DNS and the webhook API. Clearing the webhook origin also stops local processing of open events.
- Passed 101 focused Vitest checks, scoped ESLint, and the Next.js production build. A Chrome check against an isolated MongoDB saved the send-only configuration through the real admin API and confirmed format errors for optional fields when filled.
