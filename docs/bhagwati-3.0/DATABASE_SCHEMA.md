# Database schema and evolution

Source of truth: backend/src/database.ts and backend/src/catalog-migration.ts. The local QA harness uses disposable PGlite. PostgreSQL uses the same SQL model when configured. The following is the existing schema grouped by responsibility.

| Domain | Existing tables or view | Constraints and behavior |
|---|---|---|
| Accounts | customers, sessions, admin_recovery | Unique email, hashed session tokens, session expiry index, customer/session foreign key, single operator role and one-time operator recovery |
| Catalog | categories, books, book_covers, book_channels | Category FK, case-insensitive unique category name, public sort/featured index, stock and format checks. Bundles carry component IDs in an array |
| CMS and author | store_content, author_portrait, author_gallery, store_migrations | Versioned content and image revisions, published gallery flags and named migration markers |
| Commerce | orders, coupons, wishlist | Customer FK, unique customer/request key, unique provider IDs, order status checks, customer/expiry indexes. Order line, address and reservation snapshots are JSON. Coupon percentages are bounded. Wishlist customer/book pairs are unique |
| Digital | ebook_files, book_reviews, paid_books view | Book FKs, review range and unique customer/book pairs, ownership based on paid noncancelled lines and component IDs |
| Support | enquiries, enquiry_settings | Plain/bulk enquiry, inbox/delivery state and operator read marker |
| Events | notifications, notification_reads | Customer/book/order references, customer-time index, unique per-customer read state |

Current prices are stored in whole rupees and gateway amounts are converted to paise. Existing order snapshots preserve historical quantities, format and prices. Preserve those records when adding edition IDs, a payment ledger and fulfillment history.

## Proposed additive evolution

1. Establish edition metadata, ISBN/SKU validation, author relations and additional images with compatible reads for older books.
2. Add scheduled versioned CMS records and media relationships only after the content shape is approved. Keep the current CMS records as a fallback during migration.
3. Add scoped staff permissions, customer verification/recovery state, stock movement, kept payment attempts/provider events and fulfillment history as required by their phases. Avoid duplicate models where an existing table already owns the concept.
4. Capture inventory and payment changes in transactions. Require provider event/transaction identifiers to deduplicate accepted events. Add indexes based on actual filter/order workloads and PostgreSQL query plans.
5. Run additive migrations and backfill in isolated staging. Verify row counts, IDs, order totals, stock and digital access. Exercise an old-reader/new-schema rollback and restore rehearsal. Any later backup restore must account for orders taken since the backup.

PGlite initialization and fixture persistence are verified. Production PostgreSQL migration, locks with live-like traffic, retention and backup restoration remain unverified.
