---
phase: 07-traffic-intelligence-domain-workspace
verified: 2026-12-01T17:33:34Z
status: human_needed
score: 6/6 must-haves verified
covered_files:
  - ".planning/REQUIREMENTS.md"
  - ".planning/ROADMAP.md"
  - ".planning/phases/07-traffic-intelligence-domain-workspace/07-01-PLAN.md"
  - ".planning/phases/07-traffic-intelligence-domain-workspace/07-01-SUMMARY.md"
  - ".planning/phases/07-traffic-intelligence-domain-workspace/07-02-PLAN.md"
  - ".planning/phases/07-traffic-intelligence-domain-workspace/07-02-SUMMARY.md"
  - ".planning/phases/07-traffic-intelligence-domain-workspace/07-03-PLAN.md"
  - ".planning/phases/07-traffic-intelligence-domain-workspace/07-03-SUMMARY.md"
  - ".planning/phases/07-traffic-intelligence-domain-workspace/07-CONTEXT.md"
  - "src/app/admin/page.tsx"
  - "src/app/api/v1/cms/traffic/ads/route.ts"
  - "src/app/api/v1/cms/traffic/domains/[id]/affiliate/route.ts"
  - "src/app/api/v1/cms/traffic/domains/[id]/refresh/route.ts"
  - "src/app/api/v1/cms/traffic/domains/[id]/route.ts"
  - "src/app/api/v1/cms/traffic/domains/route.ts"
  - "src/components/admin/traffic/TrafficDomainDetail.tsx"
  - "src/components/admin/traffic/TrafficDomainsTable.tsx"
  - "src/components/admin/traffic/panels/AdsPanel.tsx"
  - "src/components/admin/traffic/panels/AffiliateOverview.tsx"
  - "src/components/admin/traffic/panels/SerankingPanel.tsx"
  - "src/components/admin/traffic/panels/TrafficAnalyticsPanel.tsx"
  - "src/components/admin/traffic/traffic-helpers.ts"
  - "src/lib/db/models.ts"
  - "src/lib/traffic/ads-insights.ts"
  - "src/lib/traffic/ads-transparency.ts"
  - "src/lib/traffic/affiliate-policy.ts"
  - "src/lib/traffic/cached-store.ts"
  - "src/types/traffic/ads.ts"
  - "src/types/traffic/affiliate-policy.ts"
  - "tests/api/cms-auth-401.test.ts"
  - "tests/api/cms-traffic-affiliate.test.ts"
  - "tests/api/cms-traffic-domains.test.ts"
  - "tests/browser/traffic-analytics.pw.ts"
  - "tests/components/admin-traffic-tab.test.tsx"
  - "tests/components/traffic-ads-workspace.test.tsx"
  - "tests/components/traffic-analytics-panel.test.tsx"
  - "tests/lib/traffic/ads-insights.test.ts"
  - "tests/lib/traffic/ads-transparency.test.ts"
covered_digest: "v1:sha256:5d39c4fb9e7048ec3f496b8f1151dba4bbca35c6acc8a7805db382439522b41b"
behavior_unverified: 0
overrides_applied: 0
human_verification:
  - test: "Add a merchant with published affiliate terms using a configured GEMINI_API_KEY, then open Overview and rescan."
    expected: "Affiliate status, payment minimum, category, payout method, commission and restrictions match their actual source pages where documented. Links and excerpts are accurate, and missing or conflicting terms are labeled."
    why_human: "The Gemini responses used in automation were fixtures. Successful URL Context metadata and an excerpt match do not establish that the model's quote and interpretation match the public page."
  - test: "Open Traffic for a domain using a configured TabAPI key, refresh, and open an independently configured extended report."
    expected: "The stored period, monthly trend and top countries match the upstream report. A refresh updates the report and an extended report failure stays local."
    why_human: "The browser used fixture CMS responses and the API tests replaced the external provider."
  - test: "Open Ads for a domain known to have Google ads using a configured SerpApi key. Select an advertiser, change filters, switch between grid and table and open a creative source. Review Traffic and Ads at desktop and phone widths."
    expected: "The sample timestamp and advertiser and creative details match the provider response. The link resolves to the creative in Google Ads Transparency, and the sample remains usable at both widths."
    why_human: "The provider fetch and browser sample were mocked. Live preview and detail-link availability and the visual design need review."
---

# Phase 7 Traffic Intelligence Domain Workspace Verification

**Status** `human_needed`  
**Score** 6/6 implementation must-haves verified with code and automated evidence  
**Re-verification** Initial verification  
**Goal** Admin tra cứu chính sách affiliate từ một domain, xem Category và Payment Method ở bảng, rồi mở một màn hình chi tiết trong CMS để đánh giá chính sách, traffic và quảng cáo.

## Goal achievement

| # | Observable truth | Result | Evidence |
|---|---|---|---|
| 1 | Luồng thêm domain khởi động quét bằng một Gemini key phía server. Overview hiển thị trạng thái chương trình, ngưỡng thanh toán, ngành hàng, phương thức, hoa hồng và lưu ý kèm nguồn theo từng mục. | VERIFIED with fixtures | The add callback triggers the admin page's dedicated affiliate POST after domain creation. The route uses `GEMINI_API_KEY`, persists a versioned policy with per-claim sources, and GET detail returns it. API assertions cover status, scoped USD/EUR thresholds, commission, payment conflict and unverified terms. Chromium exercised automatic scan, list summary, Overview and source links with mocked providers. |
| 2 | Bảng có Category và Payment Method, bỏ cột Điểm sơ bộ. Bấm tên domain hoặc Xem chi tiết mở cùng một màn hình có thể tải lại từ URL, theo thứ tự Overview → Traffic → Ads. | VERIFIED | `TrafficDomainsTable.tsx` consumes the saved summary and builds both entry points with `trafficWorkspaceHref`. `admin/page.tsx` reads domain and view search parameters and keys the workspace to the domain ID. The Chromium smoke covered both links, tab order, refresh and Back. |
| 3 | Traffic trình bày xu hướng, quốc gia và các số liệu hiện có. Ads hiển thị danh sách nhà quảng cáo và gallery từ mẫu Google Ads Transparency, có lọc và mở nguồn quảng cáo. | VERIFIED with fixtures | Domain detail passes its stored TabAPI report to `TrafficAnalyticsPanel`. Google Ads grouped advertisers and normalized creatives reach the gallery from one SerpApi sample via the existing Ads route. Playwright exercised report layout and keyboard access. The Chromium smoke exercised Ads selection and counted one browser request. |
| 4 | Kết quả chưa xác minh, dữ liệu chưa tải, lỗi nhà cung cấp và dữ liệu đã lưu có trạng thái riêng. Route mới kiểm tra quyền admin và xử lý quota. | VERIFIED with fixtures | `AffiliateOverview` distinguishes unscanned, unknown, conflicting, pending, failed and saved data. API tests cover 401, 403, unavailable key, provider quota versus caller quota and revision-guarded concurrent saves. The two tested ways to lose a prior source preserve the saved snapshot. |
| 5 | Partial results and provider errors are scoped to their data panels. | VERIFIED with fixtures | Traffic retains its prior report during refresh and after errors. Other reports keep their own provider state. The committed Playwright transition test exercised refresh failure, provider failure and switching domains. Ads keeps its current sample visible if a refresh fails, and the SerpApi cache test covers preservation on upstream refresh failure. |
| 6 | Filtering and display modes reuse the loaded Ads sample, with scoped counts and working source links. | VERIFIED with fixtures | `CreativeBrowser` derives filtered creatives from `data.creatives`. Grid and table render that same array. The normalizer supplies links after checking the Google host and path. Browser advertiser selection added no request. Library tests exercise filter combinations, and static component tests cover the initial controls and source links. Interactive grid/table switching and live source resolution are included in human verification. |

The four roadmap criteria cover the plan's separate D-01 through D-05 truths for the affiliate policy, table, URL navigation, stored Traffic report and shared Ads sample. Rows 5 and 6 record the additional plan truths. All five context decisions map to these rows. There are no orphaned Phase 7 requirements or later milestone phases covering pending live checks.

## Required artifacts and wiring

| Artifact | Result | Substantive behavior and consumer |
|---|---|---|
| `src/lib/traffic/affiliate-policy.ts` | VERIFIED | Affiliate POST invokes bounded discovery, retrieval and structured extraction with the same server key and system instruction. The scanner checks retrieval metadata and quote substrings before accepting claims. |
| `src/components/admin/traffic/TrafficDomainDetail.tsx` | VERIFIED | The admin workspace mounts the detail component by ID. The detail GET supplies the report, policy and notes and the navigation selects Overview, Traffic and Ads. |
| `src/components/admin/traffic/panels/AffiliateOverview.tsx` | VERIFIED | Detail renders saved policy, per-claim source links, scan status and the manual scan action. |
| `src/components/admin/traffic/panels/TrafficAnalyticsPanel.tsx` | VERIFIED | Detail supplies the stored report, refresh callback and configuration. The panel renders visit history, countries, report metrics and independently loaded provider reports. |
| `src/types/traffic/ads.ts` | VERIFIED | The SerpApi transformation and Ads workspace share the typed sample, advertiser and creative contract. |
| `src/components/admin/traffic/panels/AdsPanel.tsx` | VERIFIED | Detail mounts Ads on first open. The panel loads and refreshes the sample, presents group and creative views and keeps its filters local. |

The plan frontmatter lists artifact paths and wiring chains as strings. The GSD artifact and key-link queries returned zero parsed entries for that representation. All six artifacts and all three links were checked directly. The former detail modal was removed from the source tree, and its consumers were traced through the new workspace. The fingerprint tool covers existing files and rejects deleted paths.

## Key links and data flow

| Chain | Result | Evidence |
|---|---|---|
| Add & run → tracked ID → affiliate POST → Mongo snapshot → list and Overview | FLOWING | The create response supplies the ID. The POST reserves a Mongo revision, calls the Gemini scanner and publishes only if that revision still matches. List GET projects a summary and detail GET returns the saved policy. Refresh prioritizes prior citations within the source cap and returns an error before saving if any prior cited source lacks a usable excerpt. |
| Traffic tab → stored report and existing refresh route → analytics panel | FLOWING | Detail selects a domain row via GET. `row.report.monthly_visits`, `top_regions` and other provider slices drive the chart, table and cards. The refresh route's updated report feeds the row, and date ordering protects the list from stale updates. The new panel replaces every planned legacy report placement. |
| Ads tab → existing Ads GET → SerpApi fetch and cache → advertisers and creative gallery | FLOWING | The domain query reaches `getAds`. One sample produces the advertiser groupings and creative list and carries the provider sample time where present. The browser derives filters and display modes from that same response. The provider cache retains the prior sample across failed refresh attempts until expiry. |

## Behavioral evidence

| Check | Result |
|---|---|
| `npm test -- tests/api/cms-traffic-affiliate.test.ts -t 'caps concurrent calls'` | Verifier ran one named test successfully. The test checks the active-scan cap and rejects a late older publication. |
| `npm test -- tests/api/cms-traffic-affiliate.test.ts -t 'keeps a saved policy when a source has no usable excerpt'` | Verifier ran both cases successfully. Six new URLs compete with stored sources. A transport failure and a successful retrieval without a usable excerpt each preserve the prior policy. |
| `tests/browser/traffic-analytics.pw.ts` | Two Playwright cases passed in the orchestrator's browser run. Tests cover trend and country reflow, keyboard month values, refresh failure and state isolation on domain switch. CMS endpoints use fixtures. |
| Chromium feature smoke | Orchestrator observed add and scan, Category and Payment Method, Overview and citations, both entry links, reload and Back, Traffic, Ads filtering with one request and no horizontal overflow on mobile. CMS endpoints use fixtures. |
| Regression, type check and build | The orchestrator's final Vitest run passed all 585 tests across 64 files. The final TypeScript check and production build passed. The build generated 63 pages. |
| Lint | Whole-repository lint has existing violations. The orchestrator confirmed scoped modified files and changed lines passed their ESLint checks. |

### Probe execution

No shell probes or PASS-marker scripts are declared for Phase 7. Runtime evidence comes from API tests and browser checks.

## Requirements coverage

| Requirement | Plan | Result | Evidence |
|---|---|---|---|
| TRF-06 Affiliate scan | 07-01 | Implemented and exercised with fixtures | Add and rescan wiring, server-only key, Mongo snapshot, source-backed fields and explicit unknown/conflict. Live Gemini needs human verification. |
| TRF-07 Domain list | 07-01 | SATISFIED | Category and Payment Method use saved summaries. The active table and sort preferences exclude preliminary scoring. |
| TRF-08 Domain workspace | 07-01 | SATISFIED | Both inputs use one URL, with Overview, Traffic and Ads in order and reload and Back confirmed. |
| TRF-09 Traffic Analytics | 07-02 | Implemented and exercised with fixtures | Stored monthly series, countries and real provider response fields drive the panel. Live TabAPI needs human verification. |
| TRF-10 Ads Intelligence | 07-03 | Implemented and exercised with fixtures | Ads GET returns normalized provider data; sample grouping, filters and link rendering were exercised. Live SerpApi and Google creative target need human verification. |

## Scope and remaining checks

No blocking stubs, unwired required artifacts or unresolved debt markers were found in the phase implementation. Source discovery uses URL Context on standard merchant paths and links found on those pages. It can miss terms that are discoverable only in search. Model-generated source excerpts and interpretations need to be compared against the actual public pages. A passing fixture test validates the response pipeline and can supply both the quotation and evidence excerpt itself. Separate live Gemini, TabAPI and SerpApi keys were unavailable. The three checks in `human_verification` remain open.

A provisioned test environment should run each check with public merchant data and inspect the returned source pages. No implementation gap or later-phase deferral was identified for the verified implementation scope.

