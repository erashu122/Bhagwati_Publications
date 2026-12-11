# Current API surface

Same-origin base path: /api. JSON writes use Content-Type application/json and X-Store-Request: 1. The gallery image and eBook upload routes accept validated binary formats with the same request header. Razorpay has a separate signed raw-body webhook. Account and admin actions derive the identity from an HTTP-only session cookie.

| Access | Methods and paths | Source |
|---|---|---|
| Public/auth | GET /session; POST /register, /login, /logout, /admin/recovery-email, /admin/password-reset | backend/src/server.ts |
| Public catalog | GET /catalog, /catalog/author-photo, /catalog/covers/:id | backend/src/catalog.ts |
| Public content | GET /author-gallery, /author-gallery/:id/image, /book-channels | backend/src/author-gallery.ts |
| Public checkout/support | GET /payments/config; POST /enquiries | backend/src/payments.ts, backend/src/server.ts |
| Reviews | GET /books/:id/reviews; POST /books/:id/reviews requires eligible paid customer | backend/src/reading.ts |
| Customer profile | PATCH /profile, /address, /payment-details | backend/src/server.ts |
| Customer cart/commerce | GET /orders, /orders/:id/invoice, /coupons; POST /orders, /orders/:id/payment, /orders/:id/cancel-checkout | backend/src/server.ts, payments.ts, customer-features.ts |
| Customer collections | GET /wishlist, /library, /library/:id/download; PATCH /wishlist/:bookId | backend/src/customer-features.ts, reading.ts |
| Notifications | GET /notifications; POST /notifications/read requires customer; POST /publisher/notifications requires operator | backend/src/customer-features.ts |
| Provider | POST /payments/razorpay/webhook | backend/src/payments.ts |
| Operator offers | GET and POST /publisher/coupons | backend/src/customer-features.ts |
| Operator dashboard | GET /publisher, /publisher/overview, /publisher/enquiry-settings; PATCH /publisher/enquiry-settings, /publisher/enquiries/:id/read; POST /publisher/enquiries/:id/email | backend/src/server.ts, backend/src/author-gallery.ts |
| Operator catalog | GET /publisher/catalog; POST /publisher/catalog/books, /publisher/catalog/bundles, /publisher/catalog/categories; PATCH /publisher/catalog/books/:id, /publisher/catalog/books/:id/visibility, /publisher/catalog/bundles/:id, /publisher/catalog/categories/:id, /publisher/catalog/content, /publisher/catalog/author; DELETE /publisher/catalog/categories/:id | backend/src/catalog.ts |
| Operator gallery/channels | GET /publisher/author-gallery, /publisher/book-channels; POST /publisher/author-gallery; PATCH /publisher/author-gallery/:id/image, /publisher/book-channels/:id; DELETE /publisher/author-gallery/:id | backend/src/author-gallery.ts |
| Operator payments and digital | GET /publisher/ebooks, /publisher/reviews; PATCH /publisher/orders/:id, /publisher/orders/:id/payment, /publisher/ebooks/:id, /publisher/reviews/:id; POST /publisher/orders/:id/close-payment-link | backend/src/server.ts, payments.ts, reading.ts |

A cover/gallery image belonging to an unpublished record requires operator access. An order ID alone grants no read or invoice access. Checkout accepts a request key and expected quote and recalculates the order from current catalog data. Validations return readable error messages using HTTP status codes. For example, 401 for missing session, 403 for forbidden action, 404 for unavailable resources, 409 for stale revisions or quote conflicts and 429 for rate limiting.

Proposed endpoint changes need a scoped contract when approved. Preserve route and response compatibility during migrations. Never expose private provider headers, keys, sessions, passwords, draft media or paid files in public responses.
