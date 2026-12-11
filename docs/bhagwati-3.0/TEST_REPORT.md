# 3.0 baseline test report

Audit date: 11 December 2026. This report records the existing baseline and the tests needed for 3.0. The 3.0 application changes have not started.

| Check | Status | Evidence |
|---|---|---|
| Prior integrated QA | PASS / FAIL / NOT TESTED | final-qa-results.txt contains 65 cases: 53 pass, 4 fail, 8 not tested |
| Latest local regression rerun from the preceding audit | PASS / FAIL / NOT TESTED | node qa/final-qa.mjs recorded 49 pass, 2 fail and 9 not tested. The two failures are missing customer verification/recovery and scoped staff controls |
| Local preview availability | PASS | GET /, /books and /api/catalog returned 200 during this phase |
| Browser coverage from QA | PASS | Sampled Chrome and Edge routes, widths 390/768/1024/1440 CSS px, catalog, cart, contact, signup, login and COD |
| Chrome viewport sweep | PASS | Homepage, Books and Contact had no horizontal document overflow at 320, 375, 390, 430, 768, 1024, 1440 and 1920 px (24 checks). Desktop measurements allowed the 15 px vertical scrollbar by comparing scroll width with client width. |
| Built branch | PASS | Previous build and type checks passed. The built JS file currently measures 434,759 bytes uncompressed |
| Live gateway capability | FAIL | Live API reports disabled. Razorpay and Resend were simulated in QA |
| Live product routing | FAIL | Previously rechecked missing product returned 200 and valid product used generic initial HTML |
| Staging PostgreSQL, carrier, real email and Razorpay | NOT TESTED | Isolated provider credentials, a staging webhook/callback and a PostgreSQL copy were not supplied |
| Full cross-browser, field performance and accessibility | NOT TESTED | Firefox, Safari, device/assistive-tech checks and field Core Web Vitals were outside the sampled tests |

## Measured local Lighthouse baseline

Lighthouse 13.8.0, Chrome, local QA homepage, one run per profile. Scores are out of 100. Lab metrics are sensitive to machine state and do not represent field users.

| Profile | Performance | Accessibility | Best practices | SEO | LCP | FCP | CLS | TBT |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Mobile | 49 | 100 | 100 | 100 | 11,572 ms | 1,074 ms | 0.429 | 298 ms |
| Desktop | 71 | 100 | 100 | 100 | 2,084 ms | 300 ms | 0.430 | 0 ms |

These scores apply to this local homepage only. Treat high CLS in both profiles and mobile LCP as regressions to address before adding movement. The hero H1 was identified as the LCP element in both profiles. Lighthouse attributed most visible layout shift to the footer moving and identified a smaller desktop hero shift associated with Playfair fonts. The trace does not establish a single cause for the footer movement. Test reserved geometry around initial catalog loading and stable font metrics, then measure again under the same profiles. An automated accessibility score does not replace hands-on keyboard, touch or screen-reader testing.

## Release test additions

Cover every new control's real state changes and error handling. Test scheduled hero visibility, hover and focus pauses, off-screen behavior, swipe, no-motion mode, and keyboard focus. Check the requested width matrix from 320 px through large desktop. Run catalog/filter and CMS tests against staging data, then verify carrier, refund and role transitions. Repeat production build and lab checks after each approved implementation slice. Keep production requests read-only unless explicitly authorized.
