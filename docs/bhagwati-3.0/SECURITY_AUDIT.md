# Security audit

Scope: defensive source and fixture checks on final-qa and read-only public deployment observations. No live accounts, financial transactions or intrusive testing were used. See WEBSITE_AUDIT.md for tracked issues.

| Severity | Area | Evidence and action |
|---|---|---|
| High | Customer verification/recovery | Customer reset and verification are missing. Add expiring one-time tokens stored as hashes, session invalidation after recovery, generic responses, throttling and staging email tests |
| High | Staff permissions | One operator flag guards admin operations. Existing customer/anonymous denial passed. Introduce scoped capabilities with server enforcement and traceable admin actions |
| High | Payment and stock integrity | Locally tested server totals, concurrent stock, signed fixture capture, duplicate IDs, unsigned-event rejection and refund restoration. Stage real provider events and strengthen ledger, partial refunds and reconciliation before release |
| High | Deployment throttling | Single-process throttling is verified. Shared behavior and proxy trust across deployed instances still need testing. Introduce a shared store only after deployment requirements are agreed |
| Medium | Asset uploads and digital access | Images and PDFs have size and signature checks. Purchased content requires entitlement in tested flows. Add format-appropriate inspection and stricter isolation before private manuscript intake |
| Medium | Browser hardening | HTTPS/HSTS were observed in earlier live audit. Public storefront CSP was absent in the sampled live HTTP response. Trial an appropriate CSP and validate Razorpay and image behavior in staging |
| Medium | Input handling and data exposure | Existing scoped checks used parameterized DB queries, cross-site write protection, ownership and session guards. Confirm new routes, URLs and publication HTML are validated/sanitized and sensitive values are excluded from logs |

The scoped npm runtime dependency audit reported no known advisories at the prior check. This does not certify deployment controls or new dependencies. Full staging security verification is pending. Operator MFA and private document access require separate release decisions and tests. No Critical issue was confirmed within the reviewed scope.
