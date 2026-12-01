# Roadmap: AI Affiliate Hub

## Overview

This is a **brownfield hardening roadmap**, not a build-from-scratch plan. The V5.2 system already exists and is deployed: auth/RBAC, article CMS with SEO/GEO fields, affiliate tracking with the blacklist interceptor, Gemini article generation, insider newsletter, GA4/GSC insights, and CI/CD to the VPS all work today. The journey to done therefore runs: **secure the exposed surface** (public seed route, fallback JWT secrets, leaked Gemini key, XSS/ReDoS vectors) → **make the core metric true** (one coherent CMS flow to create and publish SEO+GEO-ready articles per V5.2) → **meet the SEO contract and performance NFRs** (accurate counts, cached reads, crawl hygiene) → **align the public presentation to the V5.2 §3 Bento standard under the aidealsuk.com brand** (user decision D-003, overriding the spec's `aiaffiliatehub.com` branding values) → **harden production** (modular codebase, regression net, resilient deploys, visible errors). Every phase closes evidence-backed gaps from `.planning/codebase/CONCERNS.md`, `GO_LIVE_TASKLIST.md`, and the governing spec — nothing is rebuilt that already works.

## Phases

**Phase Numbering:**

- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

- [x] **Phase 1: Security Remediation** - Close the critical exposure holes: destructive seed route, forgeable CMS auth, secrets in source, XSS/ReDoS/abuse vectors (completed 2026-09-20)
- [x] **Phase 2: CMS End-to-End (V5.2)** - One working create→edit→publish flow with SEO/GEO fields, correct RBAC, and the blacklist bulk import + sweeper (completed 2026-09-22)
- [ ] **Phase 3: SEO/GEO & Performance Hardening** - Accurate view counts, cached public reads, crawl-clean URLs, verified tracking pipeline
- [ ] **Phase 4: V5.2 Presentation & Brand Alignment** - Bento 7:5 hero, Breaking News ticker, V5.2 palette, settings-driven aidealsuk.com branding (D-003), branded 404/error pages
- [ ] **Phase 5: Production Readiness** - Modular admin, single canonical schema layer, regression test net, deploy health check + rollback, error monitoring
- [x] **Phase 6: Traffic Intelligence Tab (traffic-web integration)** *(INSERTED)* - Admin-only Traffic tab: credential management, persistent domain list with Add & run, List-Domain table, detail modal with 5 extended panels (completed 2026-11-14; manual UAT with live TabAPI key deferred)
- [ ] **Phase 7: Traffic Intelligence Domain Workspace** - Quét chính sách affiliate bằng Gemini, bổ sung Category và Payment Method, mở chi tiết domain với ba tab Overview, Traffic, Ads.

## Phase Details

### Phase 1: Security Remediation

**Goal**: The site is safe to expose to the open internet — no unauthenticated destructive access, no forgeable CMS auth, no secrets in source, and public inputs can't be abused for injection, DoS, or analytics poisoning.
**Depends on**: Nothing (first phase)
**Requirements**: SEC-01, SEC-02, SEC-03, SEC-04, AUTH-01, AFF-01, AFF-03
**Success Criteria** (what must be TRUE):

  1. An unauthenticated request to the seed endpoint is refused in production — a public URL can no longer wipe the database or reset admin credentials
  2. A JWT self-signed with any previously-hardcoded fallback secret is rejected with 401 by every CMS route, and logout revocation applies uniformly across all of them
  3. Source contains zero secret literals (JWT secrets, Gemini key, leaked project ID); starting without a required secret fails fast with an actionable error message
  4. A click on a blacklisted affiliate link shows the warning page with all blacklist-supplied text rendered inert (no HTML/script injection) and no third-party CDN script loaded
  5. Bursts of unauthenticated writes (subscribe / tracking click / redirect) are rate-limited, a crafted ReDoS search pattern does not hang the server, and affiliate `base_url` values are restricted to http(s)

**Plans**: 7/7 plans executed

Plans:
**Wave 1**

- [x] 01-01-PLAN.md — `/blocked` interception vertical: RSC warning page, 302 redirect swap, XSS-safe rendering (SEC-03, AFF-03)
- [x] 01-02-PLAN.md — Seed surface deletion + reset-admin CLI + security regression gate (SEC-01)
- [x] 01-03-PLAN.md — Affiliate base_url http(s) scheme validation at the write boundary (AFF-01)

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 01-04-PLAN.md — Canonical JWT auth swap on 7 CMS routes + parameterized 401 suite (AUTH-01)
- [x] 01-05-PLAN.md — Abuse controls: rate limiting + click dedupe on public write endpoints (SEC-04)

**Wave 3** *(blocked on Wave 2 completion)*

- [x] 01-06-PLAN.md — Secrets purge, D-07 key precedence, masked settings API, D-08 gates (SEC-02)
- [x] 01-07-PLAN.md — IP trust fix (last-hop XFF + Nginx overwrite) + ReDoS hardening (SEC-04, D-14)

### Phase 2: CMS End-to-End (V5.2)

**Goal**: An admin can create and publish an SEO+GEO-ready article end-to-end through one coherent CMS flow per the governing V5.2 spec — correct RBAC, working edit loop, taxonomy and user management, and the blacklist import with retroactive sweeper.
**Depends on**: Phase 1
**Requirements**: CMS-01, CMS-02, CMS-03, CMS-04, CMS-05, AUTH-02, AUTH-03, AUTH-04, AFF-04
**Success Criteria** (what must be TRUE):

  1. An admin creates an article via the CMS with focus keyword, key takeaways, entities and FAQ Q&A pairs, publishes it, and the public article page renders the content with FAQPage JSON-LD embedded
  2. An admin reopens any published article in the editor, changes fields, and saves — the edit flow works with no empty editor or silent 401 failures
  3. An editor/author account sees only their own articles, receives 403 on affiliate-link management, and can attach existing links at top/middle/footer positions that render in order on the public page
  4. An admin manages users (role, status, name, avatar) and the two-level AI-niche taxonomy (categories + sub-categories)
  5. An admin pastes a Google Sheet URL and the blacklist imports with root domains extracted, and matching active affiliate campaigns are deactivated by the retroactive sweeper

**Plans**: 9/9 plans executed

Plans:
**Wave 1**

- [x] 02-01-PLAN.md — Async `getAuthUser` inactive/missing-user lockout across all 27 CMS routes (AUTH-04, D-15, C-2)
- [x] 02-02-PLAN.md — FAQPage JSON-LD on the public article page + canonical placement render order (CMS-02, CMS-03, C-1, A2)
- [x] 02-03-PLAN.md — Editor consolidation: delete orphan editors, shared auth-fetch helper, no-empty-editor guard (CMS-01, CMS-05, D-01/D-02/D-03/D-04)

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 02-05-PLAN.md — User management (role/status/name/avatar, no password) + RBAC regression suite + admin-tab hiding (AUTH-02, AUTH-03, AUTH-04, D-13/D-14/D-16)

**Wave 3** *(blocked on Wave 2 completion)*

- [x] 02-04-PLAN.md — Blacklist import backgrounded + batched sweep + reversible Re-sweep route/UI (AFF-04, D-05/D-06/D-07/D-08)

**Wave 4** *(blocked on Wave 3 completion)*

- [x] 02-06-PLAN.md — V5.2 §1.2 taxonomy seed (idempotent) + editor category/FAQ/GEO alignment (CMS-04, D-09/D-10/D-11/D-12)

**Gap Closure** *(verification gaps)*

- [x] 02-07-PLAN.md — Admin-only guard on POST /cms/blacklist + affiliate pre-check token fix (CR-03, CR-01, AUTH-03, AFF-04)
- [x] 02-08-PLAN.md — Edit-user modal relocation + sub-category ObjectId pass-through + route validation (CR-02, CR-04, WR-07, AUTH-04, CMS-04)
- [x] 02-09-PLAN.md — Pure verdict-by-position selector replacing index-based split (WR-02, CMS-03)

### Phase 3: SEO/GEO & Performance Hardening

**Goal**: The public site meets the V5.2 SEO contract and the standing performance NFRs — analytics that can be trusted for commission decisions, cached reads that survive ad-traffic and crawler bursts, and crawl-clean URLs.
**Depends on**: Phase 2
**Requirements**: SEO-01, SEO-02, SEO-03, PERF-01, PERF-02, AFF-02
**Success Criteria** (what must be TRUE):

  1. Five rapid reloads of the same article within one minute increment `view_count` exactly once, and concurrent views never lose increments
  2. `/?q=` search URLs are noindex with a clean canonical; the sitemap lists only published articles and serves from cache rather than querying Mongo per crawler request
  3. Publishing from the CMS makes an article appear on the public site within the revalidation window; repeated article/homepage requests don't each hit Atlas, and list APIs return excerpts instead of full article HTML
  4. Legacy `/bai-viet/[slug]` URLs redirect to `/article/[slug]`, and every article page embeds `NewsArticle` JSON-LD with its exact canonical URL
  5. A public affiliate click logs IP, user-agent, time and article context, then 302s to the campaign URL with `sub_id` appended; rendered CTAs carry `rel="nofollow sponsored" target="_blank"`

**Plans**: 4/4 plans planned

Plans:
**Wave 1**

- [x] 03-01-PLAN.md — Article page view counting (after() + $inc + dedupe) + React.cache/unstable_cache layered caching (PERF-02, PERF-01, D-01–D-07)
- [x] 03-02-PLAN.md — Crawl hygiene: 308 legacy redirect, /?q= noindex, sitemap/robots ISR, list API + homepage excerpt projection with fallback + Cache-Control headers (SEO-01, SEO-03, PERF-01, D-08–D-13)

**Wave 2** *(blocked on Wave 1 completion)*

- [ ] 03-03-PLAN.md — CMS cache bust wiring (revalidateArticle/revalidateSitemap) + blacklist domain-indexed query optimization (PERF-01, D-04/D-09/D-16)
- [ ] 03-04-PLAN.md — Regression verification: NewsArticle JSON-LD canonical test + affiliate click tracking pipeline test (SEO-02, AFF-02, D-14/D-15)

### Phase 4: V5.2 Presentation & Brand Alignment

**Goal**: The public frontend presents the V5.2 §3 B2B Bento experience under the aidealsuk.com brand (user decision D-003, overriding the spec's `aiaffiliatehub.com` branding values) — the governing spec's layout, palette, and settings-driven identity replace the current deviating editorial theme.
**Depends on**: Phase 3
**Requirements**: PUB-01, PUB-02, PUB-03, SEO-04
**Success Criteria** (what must be TRUE):

  1. The homepage hero is the Bento 7:5 layout — a large featured card plus two stacked secondary niche cards with view counts and category labels — with a Breaking News ticker directly under the nav linking the featured article
  2. Public pages render in the V5.2 light palette (soft gray background, white cards, Royal Blue primary, Coral Orange conversion CTAs, Mint Emerald verified labels) and are flawless on mobile
  3. Homepage tabs follow the V4 grouping logic — Hot (featured + 7-day interaction), Most Viewed (`view_count DESC`), Newest (`created_at DESC`) — and category pages offer sub-category quick filters
   4. Site-wide branding and metadata (site title, canonical `aidealsuk.com` per D-003, geoTarget, theme colors) come from the settings singleton — production settings carry aidealsuk.com values and rebranding needs no code change
  5. Unknown URLs render a branded 404 with the correct HTTP status and a link home, and server errors render a branded error page instead of raw Next.js screens

**Plans**: TBD
**UI hint**: yes

### Phase 5: Production Readiness

**Goal**: The codebase is safe and cheap to change, the critical flows are pinned by a regression net, and a failed deploy or a production 500 can never pass silently.
**Depends on**: Phase 4
**Requirements**: HYG-01, HYG-02, OPS-01, OPS-02, OPS-03
**Success Criteria** (what must be TRUE):

  1. A parameterized test proves every `/api/v1/cms/*` route returns 401 without a token, and CI fails if any route regresses
  2. Only one canonical schema/data layer exists — the dead schema twin, orphaned components, unused dependencies and sqlite artifacts are gone — and `npm run build` plus `npm test` stay green
  3. The admin CMS is split tab-by-tab into modules with shared typed hooks, with navigation and URL-state behavior unchanged
  4. A deployment that fails its post-start health check rolls back to the previous bundle — a bad deploy never leaves the site down
  5. Production errors are observable without SSH — 500s surface to an error-tracking sink

**Plans**: TBD

### Phase 6: Traffic Intelligence Tab (traffic-web integration) *(INSERTED — new feature scope, approved 2026-11-13)*

**Goal**: An admin opens one Traffic tab in the CMS and manages everything the standalone traffic-web app does: enters the traffic-web API keys (TabAPI, SerpApi, WhoisXML, SE Ranking, Trustpilot scraper URL), tracks a persistent list of domains with "Add & run", reads a List-Domain table of core traffic metrics, and opens a detail view per domain (core TabAPI report + click-to-load Whois/Trustpilot/SE Ranking/Google Ads/Referring-sites panels) — modeled on the Affiora guide List Domain UX. Data logic is ported from `D:\affiliate\traffic-web` (dependency-free libs + types); traffic-web itself is not modified.
**Depends on**: Phase 2 (admin shell + auth + settings pattern). Independent of Phases 3–5; may execute in parallel.
**Requirements**: TRF-01, TRF-02, TRF-03, TRF-04, TRF-05 (new — see phase plan for definitions)
**Success Criteria** (what must be TRUE):

  1. In the Traffic tab, an admin can enter and save all five traffic-web credentials plus `TRAFFIC_MONTHS` (3–12); GET returns only masked values, credentials live server-side (DB primary, env fallback), and the route is admin-only (401/403 enforced)
  2. An admin types a domain or URL, clicks "Thêm & chạy", and the domain appears in the List table with visits/month, global rank, country rank, bounce rate, pages/visit, top country, MoM trend and last-updated — or a Vietnamese error if TabAPI fails
  3. The tracked domain list persists in MongoDB across restarts; "Làm mới" forces a re-fetch and delete removes the domain
  4. Clicking "Chi tiết" opens a modal with the full core report (6 metric cards, monthly history, traffic sources, top countries, keywords, AI referrals) and five click-to-load extended panels that show a "chưa cấu hình key" state when their key is absent
  5. `npm run lint`, `npm test` and `npm run build` stay green; every new CMS route is covered by the parameterized 401/403 auth gate inventory

**Plans**:
- [x] 06-01-PLAN.md — Traffic backend: port traffic-web data layer (12 libs + 6 type modules), masked credential storage (DB primary/env fallback), TrafficDomain collection with add&run/refresh/detail/delete, and all 11 CMS traffic routes (config, domains CRUD, 7 provider panels) — complete 2026-11-14
- [x] 06-02-PLAN.md — Traffic tab UI: admin-only ?tab=traffic tab, credential settings card (masked display, PUT only-changed-fields, db/env/missing chips), Add & run + 10-column List-Domain table (client search/sort/MoM trend, refresh/delete), detail modal (6-section core report + 5 click-to-load panels with missing-key states) — complete 2026-11-14

### Phase 7: Traffic Intelligence Domain Workspace

**Goal**: Admin tra cứu chính sách affiliate từ một domain, xem Category và Payment Method ở bảng, rồi mở một màn hình chi tiết trong CMS để đánh giá chính sách, traffic và quảng cáo.
**Depends on**: Phase 6. Có thể triển khai độc lập với Phases 3–5.
**Requirements**: TRF-06, TRF-07, TRF-08, TRF-09, TRF-10
**Success Criteria**:

1. Luồng thêm domain khởi động quét bằng một Gemini key phía server. Overview hiển thị trạng thái chương trình, ngưỡng thanh toán, ngành hàng, phương thức, hoa hồng và lưu ý kèm nguồn theo từng mục.
2. Bảng có Category và Payment Method, bỏ cột Điểm sơ bộ. Bấm tên domain hoặc Xem chi tiết mở cùng một màn hình có thể tải lại từ URL, theo thứ tự Overview → Traffic → Ads.
3. Traffic trình bày xu hướng, quốc gia và các số liệu hiện có. Ads hiển thị danh sách nhà quảng cáo và gallery từ mẫu Google Ads Transparency, có lọc và mở nguồn quảng cáo.
4. Kết quả chưa xác minh, dữ liệu chưa tải, lỗi nhà cung cấp và dữ liệu đã lưu có trạng thái riêng. Route mới kiểm tra quyền admin và xử lý quota.

**Plans**:

Wave 1
- [x] 07-01-PLAN.md — Luồng từ danh sách vào màn chi tiết, quét chính sách và hiển thị Overview (TRF-06, TRF-07, TRF-08)

Wave 2 *(sau Wave 1)*
- [x] 07-02-PLAN.md — Traffic Analytics và các báo cáo đã có (TRF-09)
- [x] 07-03-PLAN.md — Ads Intelligence với nhà quảng cáo, bộ lọc và gallery (TRF-10)

## Progress

**Execution Order:**
Phases 1–5 follow their numeric dependencies. Phase 6 depends on Phase 2. Phase 7 depends on Phase 6.

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Security Remediation | 7/7 | Complete    | 2026-09-20 |
| 2. CMS End-to-End (V5.2) | 9/9 | Complete    | 2026-09-22 |
| 3. SEO/GEO & Performance Hardening | 2/4 | In progress (Wave 1 done) | - |
| 4. V5.2 Presentation & Brand Alignment | 0/? | Not started | - |
| 5. Production Readiness | 0/? | Not started | - |
| 6. Traffic Intelligence Tab (INSERTED) | 2/2 | Complete (manual UAT with live TabAPI key deferred) | 2026-11-14 |
| 7. Traffic Intelligence Domain Workspace | 3/3 | Executed (live provider UAT pending) | - |

---

## Notes

- **Brownfield baseline:** 20 of 31 requirements are `verify` or `partial` — implemented and needing evidence or defect-fixes, not greenfield builds. The two true `gap` features are the V5.2 §3 public presentation (Phase 4) and the security/ops hardening (Phases 1 & 5).
- **Known standing risk (outside phase scope):** the production MongoDB Atlas credential was leaked in git history and remains valid because the cluster is third-party-owned (SEC-01 residual, blocked on owner action). Recorded in PROJECT.md Constraints; treat migrations/backups accordingly.
- **Deferred to post-v1:** "Scheduled" publishing status (mockup-only, no spec definition), staging environment, Redis-backed rate-limit/token stores (valid only at ≥2 instances).
