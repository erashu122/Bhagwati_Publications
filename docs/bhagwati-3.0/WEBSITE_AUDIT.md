# Bhagwati Publications 3.0 website audit

Audit date: 11 December 2026. Baseline: the attached local final-qa worktree, based on 8852dc2 with earlier QA changes. The Vercel deployment is a separate baseline. This phase documents the audit and proposed upgrade.

## Summary

- The bookstore has a functional React/Vite storefront, an Express API, an existing publisher dashboard and a shared TypeScript model. It runs against PostgreSQL when configured and isolated PGlite locally.
- The prior QA evidence covers account and operator boundaries, catalog changes, COD, coupons, invoice ownership, stock concurrency, and simulated capture and refunds. Chrome and Edge sampled storefront routes and responsive widths. Use the [test report](TEST_REPORT.md) for limits.
- Live online checkout was disabled in the read-only deployment check. The deployed product shell had generic metadata and returned 200 for a missing book. The local QA route returns 404.
- The existing visual identity uses a navy-and-warm-paper palette with DM Sans, Playfair Display and Noto Sans Devanagari. Retain the recognizable logo and editorial typography.

## Routes, code and data

| Area | Verified baseline or source evidence | Source |
|---|---|---|
| Storefront | Home, Books, Details, Author, About, Contact, policies, cart, checkout and custom fallback | frontend/src/App.tsx, frontend/src/pages |
| Accounts | Sign-up, login, admin recovery, account/notifications and publisher access. One saved address and an operator role flag | frontend/src/account.tsx, backend/src/server.ts |
| Discovery | Client-side matching, categories, price sorting, related books and a browser-local bag. Entire public catalog is requested on route changes/focus | frontend/src/catalog.tsx, frontend/src/pages/Books.tsx, backend/src/catalog.ts |
| Admin | Catalog and content, author profile/gallery, bundles, eBooks, reviews, coupons, enquiries, announcements, orders and overview | frontend/src/pages/Publisher.tsx, backend/src |
| Content | Catalog and core CMS are DB-backed. Pending title teaser, navigation and some branding/support copy are source-managed. Local DB initializes with seed titles | shared/content.ts, shared/books.ts, frontend/src/pages/Home.tsx, backend/src/catalog-migration.ts |
| Production | Vercel routes API requests to one Express function. Product pages use the static shell | api/index.ts, vercel.json |

## Confirmed issues and traceability

| ID and severity | Page and affected files | Reproduce and root cause | Fix, test and remaining limits |
|---|---|---|---|
| BP-01 High | Checkout, backend/src/payments.ts | Read the live payment config. It reports online disabled. The public response gives no configuration diagnosis | Keep the existing gateway. Configure isolated test checkout/callback and exercise payment/reconciliation. No real provider test was performed |
| BP-02 High | Account, backend/src/server.ts, frontend/src/pages/Account.tsx | Register a fixture. It gets a session immediately. Forgot password is wired only to the operator recovery flow | Add customer verification and recovery with expiring one-time tokens. Admin recovery passed locally. Customer journeys are missing |
| BP-03 High | Admin, backend/src/database.ts and server.ts | Inspect a protected publisher route. Authorization checks the operator flag, with no staff roles or event trail | Add least-privilege scoped roles and audit records. Anonymous/customer denial and operator access passed locally |
| BP-04 Medium | Product URL, vercel.json, backend/src/server.ts, frontend/index.html | Request a nonexistent live product and inspect initial HTML for an existing one. The static rewrite emits the generic shell | Built Express server already returns 404 on final-qa. Deployable metadata and missing-product behavior still need staging verification |
| BP-05 High | Digital checkout / refunds, backend/src/server.ts, payments.ts and reading.ts | Previously purchase a digital title with no PDF, or simulate capture and full refund prior to shipment | Earlier final-qa fix validates file readiness and settles pre-fulfillment refund, library access and stock atomically. Local regression passed. Prior production data and real gateway remain unverified |
| BP-06 Medium | Homepage, frontend/src/pages/Home.tsx, CatalogAdmin.tsx and shared/content.ts | Look for the pending print title in the catalog. The homepage teaser is maintained separately from the DB | Already moved outside the sales grid in final-qa, with a contact link. Move into scheduled CMS data after verifying content |
| BP-07 Medium | Catalog, frontend/src/catalog.tsx and backend/src/catalog.ts | Observe the unbounded catalog snapshot fetched by the provider on route/focus. The API returns previews alongside listings | Add bounded search and independent detail retrieval. Measure cache and query behavior against staging data |
| BP-09 Medium | Homepage, frontend/src/catalog.tsx, App.tsx and styles.css | Run Lighthouse against the local built homepage. Mobile performance was 49 with 11.57 s LCP. CLS was approximately 0.43 in both profiles | Stabilize first render before adding autoplay. Most measured movement involved the footer, with a smaller desktop font-associated shift. Confirm root causes by measuring candidate fixes |
| BP-08 Medium | Public pages, frontend/src/styles.css, frontend/src/App.tsx | The current Chrome reflow sweep found no document overflow on Home, Books and Contact across the eight requested widths. Prior QA sampled two Chromium browsers. Physical devices, all pages and assistive technology remain unverified | Fix measured failures first and test every new component on keyboard, touch and reduced motion. See TEST_REPORT.md |

No Critical vulnerability was confirmed within this scope. Low-priority cleanup candidates include stale setup text and legacy logo/SVG assets. Trace references before deleting any asset. The frontend book-data re-export is actively imported. Competing dashboard routes /admin and /publisher share the same component and serve existing links.

## Deliverables

[Feature matrix](FEATURE_MATRIX.md) · [Competitor analysis](COMPETITOR_ANALYSIS.md) · [Design system](DESIGN_SYSTEM.md) · [Animation guide](ANIMATION_GUIDE.md) · [Roadmap](DEVELOPMENT_ROADMAP.md) · [Database](DATABASE_SCHEMA.md) · [API](API_DOCUMENTATION.md) · [Security](SECURITY_AUDIT.md) · [Tests](TEST_REPORT.md) · [Changelog](CHANGELOG.md) · [Deployment](DEPLOYMENT_GUIDE.md)
