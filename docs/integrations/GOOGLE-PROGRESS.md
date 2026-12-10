# Google Insights implementation

| Milestone | Status |
| --- | --- |
| M0 Repository audit | Complete |
| M1 Shared authentication | Implemented and tested with mocked Google responses |
| M2 Discovery | Implemented and tested with paginated GA4 and Search Console fixtures |
| M3 Domain verification | Implemented and tested with mocked providers and DNS responses |
| M4 Admin controls | Implemented in the existing Integrations tab |
| M5 Reporting and compatibility | Implemented and covered by the existing integration regressions |
| M6 Tests and setup guide | Implemented. Live acceptance awaits administrator consent and a staging DNS approval. |

The site stores website settings in `Setting` and provider configuration in `RuntimeIntegration`. The existing importer copies legacy Google and Resend settings into `RuntimeIntegration`. The public layout reads MongoDB to render one GA4 tag and an optional Search Console meta tag. SEO Insights uses shared Google report clients and a six-hour MongoDB cache keyed by integration revisions. Resend already has Cloudflare zone lookup, DNS comparison, explicit preview approval and resumable writes.

Google reporting previously required Service Account credentials and runtime reads omitted the legacy environment fallback. Existing items used a shared switch for public tags and reporting. The new settings retain the existing MongoDB models, AES-256-GCM encryption, reporting clients and DNS helpers. The callback uses PKCE, encrypted verifier storage, and short-lived state bound to the administrator's browser. MongoDB serializes access-token refresh. The shared account revision invalidates report caches after credential changes. Separate switches derive initial values from legacy settings. Existing documents need no migration.

The Google settings and reporting logic are in `src/lib/google/`. The CMS endpoint is in `src/app/api/v1/cms/integrations/google/`, and the state-gated callback is in `src/app/api/v1/integrations/google/callback/`. The existing dashboard, runtime integration store, and DNS helper supply the UI, persistence, and provider behavior. Tests cover OAuth state and scope handling, legacy credentials, report caching, independent switches, and resumable TXT verification.

The full Vitest suite passed 613 tests on Node 20 using a temporary `Promise.withResolvers` compatibility shim for an existing Traffic Intelligence test. All 124 targeted Google, integration, CMS authorization and fetch regressions passed on Node 20 without the shim. The production build, standalone type check, and Git diff checks passed. Chrome smoke checks with mocked responses covered desktop and mobile layouts, tracking confirmation, and the TXT preview. Repository lint reported 133 errors and 79 warnings, with zero findings in the integration and authorization files. The admin page's lint counts matched its baseline.

Live acceptance requires an administrator to authorize Google and approve any staging DNS or Google property writes. The [setup guide](SETUP.md) contains the manual acceptance scenarios.
