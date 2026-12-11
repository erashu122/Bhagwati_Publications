# Animation and carousel guide

Proposed for Phases 3 and 4. The existing storefront contains CSS transitions and a reduced-motion rule. No new motion dependency has been installed for 3.0.

| Interaction | Target duration | Implementation direction |
|---|---:|---|
| Buttons, wishlist, focus/shadow feedback | 150–220 ms | CSS opacity/transform with stable layout |
| Drawer, menu, toast and dialog | 180–300 ms | Layered fade/translate. Preserve focus and existing actions |
| Card/section entrance | 300–600 ms | Short one-time reveal. Render content immediately, including when JavaScript or motion is unavailable |
| Hero change | 250–450 ms | Reserved media dimensions. Non-blocking fade with the next slide already laid out |
| Hero autoplay | 5.5 seconds default | Run only for multiple valid published slides while in view |

Carousel controls: previous, next, named slide buttons and a persistent pause/play control. Pause on hover, keyboard focus, tab invisibility and when off-screen. Respect prefers-reduced-motion by disabling autoplay and nonessential entrances. A manual pause survives pointer leave and focus changes. Keep arrows and swipe optional paths to the same actions, with vertical page scrolling preserved. Announce manual slide changes without repeatedly speaking autoplay announcements. Inactive content must not remain in the tab order.

Use CSS transitions first. Add a library only if measured and justified, especially for swipe/interaction behavior. Avoid background parallax that fights reduced motion or shifts content. Use transform, opacity, reserved geometry and image dimensions. A product sample must remain readable with previous/next page controls without the page-flip effect. Orders and analytics animate only after real records load, with meaningful values accessible immediately.

Acceptance: no blocked interaction, no duplicate click during transition, no clipping/focus loss, controls work with keyboard and touch, manual pause works, zero/one slide has no timer, scheduled visibility is enforced by the server, and image sizes/fetch priority are profiled on simulated mobile.
