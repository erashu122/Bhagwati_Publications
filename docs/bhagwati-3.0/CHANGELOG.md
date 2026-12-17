# Changelog

## 3.0 | Audit and design baseline | 11 December 2026

- Added the requested audit, comparison, feature matrix, design, motion, roadmap, data, API, security, test and deployment documentation.
- Measured the local QA homepage in Lighthouse mobile and desktop profiles.
- No application feature, database migration or deployment was performed in this 3.0 phase.

## Existing local final-qa work carried forward

- Blocked payment for an eBook without a PDF, including mixed bundles.
- Made a full pre-fulfillment refund cancel the order and restore stock once, with digital access revoked.
- Moved the pending book announcement outside the sales catalog.
- Fixed hard-refresh routes in the built Express server and returned a real 404 for unknown local product URLs.
- Added the repeatable QA suite and its case-by-case report.

The QA changes are present in the attached development worktree. The production deployment has its own status.
