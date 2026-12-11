# Premium editorial design system

Proposed for Phase 3. Current approved baseline is the existing storefront. Adopt changes incrementally through CSS custom properties in frontend/src/styles.css and the existing React components.

| Semantic role | Proposed token value | Use |
|---|---|---|
| Brand navy | #142B40 | Main navigation, primary actions, key ink |
| Gold | #B68B45 | Decorative highlights, rules, icons |
| Warm cream | #F7F3EA | Editorial background, hero copy panel |
| White and soft background | #FFFFFF and #F8FAFC | Cards, admin tables, underlying canvas |
| Text / muted | #1E293B and #64748B | Body and secondary text, with contrast verified on each surface |
| Border | #E2E8F0 | Subtle dividers. Stronger focus/control boundaries where needed |
| Success / error | #15803D and #DC2626 | Text plus icon or explicit status |

Retain the logo and existing shipped fonts. Use Playfair Display for headings, DM Sans for body and Noto Sans Devanagari for Hindi. Apply the Hindi language attribute to text and avoid tight tracking on Devanagari letters. Set body copy with a readable measure and moderate heading scales.

Spacing uses a 4 px base with 8, 12, 16, 24, 32, 48 and 64 px steps. Use 6–8 px radii on fields and 12 px on editorial cards. Reserve elevation for dialogs, drawers and focused surfaces. Motion durations come from ANIMATION_GUIDE.md. Prefer CSS-native transitions and reserved/aspect-ratio space for covers.

Header: logo, global search, category navigation, account, wishlist and bag. Collapse navigation and bring search to the next row on narrow screens. Keep a visible focus indicator, 44 px touch targets where possible and a usable search field with native fallback. Sticky behavior must leave page anchors unobscured.

Homepage: one lead story or approved banner, language/category discovery, curated and data-backed shelves, author/editorial area and footer with verified contact and support. Hide empty sections. Product cards always show actual price or unavailable status, and preserve independent link and button targets.

Product: large cover, edition details, price/availability and a compact buy area. Progressive disclosure for samples and specifications. On mobile, add a sticky purchase area only if it does not overlap focus, keyboard or cart actions. Admin tables use responsive column priority, clear labels and an explicit detail view for smaller screens.

Review widths: 320, 375, 390, 430, 768, 1024, 1440 and 1920 CSS px. Test keyboard navigation, visible focus, zoom/reflow, text contrast, announcements, forced colors where supported, and reduced motion. The proposed palette has not been applied or certified across the site.
