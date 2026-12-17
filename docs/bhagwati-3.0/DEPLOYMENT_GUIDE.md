# Development, staging and deployment

## Local

The attached final-qa worktree contains the existing fixes. With Node 22.18 or newer, install locked dependencies using npm ci, run npm run check and npm run build, and start the development server with npm run dev. To serve the production build locally, use npm run preview. Use localhost and an isolated STORE_DATABASE_DIR. Preview should use a disposable copy or seed data. For the fixture QA suite, run node qa/final-qa.mjs after building, with optional report path as the first argument. Known product gaps can cause a nonzero test exit even when verified scenarios pass.

## Staging gates

- Separate PostgreSQL, mail and payment credentials, origin and webhook. Exact provider configuration must match the stage. The current payment credential check requires a live-prefixed key when running on Vercel and current callbacks use a shared fixed origin. Make test-mode staging compatible before asking the owner to enable anything in production.
- Keep DATABASE_URL or NEON_DATABASE_URL, Razorpay keys/webhook secret, and Resend settings in server environment only. Avoid logging secrets. Keep webhooks signed and use staging addresses and payment fixture records.
- Rehearse backup and restore, additive schema migrations, ownership and stock transitions on staging PostgreSQL. Verify customer/order counts, invoice totals and media access.
- Verify read-only public routes, actual product 404s, initial metadata, assets and API behavior. Local Express route tests alone cannot validate Vercel rewrites.
- Confirm catalog media/content rights, contact details and provider settings. Release requires explicit approval and acceptance of any open blocker.

## Rollback

Record the prior deployment version before approving a release. Roll back the application while retaining compatible additive data changes. Isolate the gateway if needed and reconcile provider state and stock before retry. A database restore must account for orders, refunds and inventory changed after the backup. Never run corrective operations against production during a development audit.
