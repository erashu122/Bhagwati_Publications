# Bhagwati Publications 3.0 development roadmap

Scope: independent publisher and bookstore. Keep one existing storefront and one publisher workspace. Build on the separate local development worktree. Agree the next slice before starting implementation. Production deployment, destructive data changes and major architecture changes require explicit approval.

| Phase | Deliverable | Acceptance checkpoint |
|---|---|---|
| 1. Audit and competitor comparison | Existing QA evidence, 12 baseline project documents and local Lighthouse metrics | Every feature has an evidence status, with first-slice approval pending |
| 2. Critical fixes and security | Carry forward final-qa inventory/refund safeguards. Decide customer account security, staff boundaries and staging payment/callback work | Verify owner checks, token expiry/replay, operator rules, payment and stock |
| 3. Premium design foundation | Brand tokens, Hindi/English typography, responsive header/footer, semantic controls, improved states | Reflow at 320–1920 CSS px, contrast and keyboard review, no regression in cart or account |
| 4. Animated homepage and CMS | One hero component plus scheduled slides, responsive media, controls, homepage ordering and visibility | Validated CMS publish and preview. Autoplay/keyboard/pause/reduced motion tested. Media has dimensions and loading priorities |
| 5. Catalog and details | Structured metadata, bounded search/filter API, autocomplete, priced/available cards, edition details and genuine shelves | Verify ISBN matching, combined filters, pagination, media and authenticated digital access |
| 6. Customer journey | Preserve bag persistence and checks. Improve checkout, address handling, order tracking, support and recovery experiences | Exact totals, retry behavior, order ownership and responsive forms |
| 7. Admin interface | Responsive tables and navigation, staff permissions, CMS controls and records-based analytics | Deny each unauthorized operation. Verify totals and pagination |
| 8. Commerce operations | Payment ledger, workflow transitions, stock movement, refund/reconciliation and reports | Staging fixtures verify capture, expiry, voids, returns and safe stock updates |
| 9. Publication operations | External submissions, approvals and royalty tasks only if contracts and intake are confirmed | Private file access and least privilege. Workflow matches publisher policy |
| 10. Automation | Approved notification templates, real campaign schedules and simple recommendations | Unsubscribe and consent verified. No invented rankings, urgency or user activity |
| 11. SEO, accessibility, performance | Product metadata, 404s, structure, caching and image/font optimization | Mobile/desktop Lighthouse rerun, cross-browser keyboard checks, deployment evidence |
| 12. Release verification | Test report, issue sign-off, staging PostgreSQL and provider rehearsal | Build, browser/user journeys and safe rollback rehearsal complete before approval to deploy |

## Recommended next slice

Apply the editorial spacing and palette through existing CSS tokens. Improve responsive navigation and stabilize the homepage layout before adding autoplay. Add only reusable controls wired to the existing catalog and CMS. Keep wishlist, bag, existing account and admin flows usable. Retest with the prior QA suite and same Lighthouse profiles. If the user prefers release blockers first, start with customer account protection and isolated gateway configuration instead.

Subsequent design approval inputs: verified brand assets and contact links, approved banner images and campaign copy, availability of sample chapter files, actual author submission policy and access to staging payment/email/PostgreSQL. Use real public content and hide optional modules until data is available.
