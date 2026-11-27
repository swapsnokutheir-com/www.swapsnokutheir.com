# SWAPNO KUTHEIR — Cinematic Homepage Redesign

## 1. Visual Palette & Dual-Surface Balance
The storefront balances dark editorial storytelling bands with bright, warm-ivory shopping zones so product photography, prices, and interactive controls remain legible across all devices:

| Token Role | Hex Value | Usage Scope |
| --- | --- | --- |
| Cinematic Midnight Navy | `#0B1422` | Primary hero stage, cinematic overlays, navigation chrome, digital membership card base |
| Deep Charcoal | `#17191C` | Atmospheric ground, gradient stops, secondary panels |
| Royal Navy | `#172A43` | Header bar, secondary CTA glass buttons, interactive accents |
| Champagne Gold | `#D8C29A` | Primary CTA fill, typography highlights, SK monogram border, tier badges |
| Warm Ivory | `#F7F4ED` | Department strip, featured product catalogue (`sk-ivory-surface`), high-contrast QR backing |
| Soft Bronze | `#9B7950` | Secondary editorial metadata, labels, hairline dividers |

## 2. Full-Width Cinematic Hero (`src/components/CinematicHero.tsx`)
Replaced the static slider with `CinematicHero`, supporting scheduled films managed via the database (`cinematic_campaigns` table):
- **Headline**: `CRAFTED IN BANGLADESH. DESIGNED FOR THE WORLD.` (bilingual English/Bengali support).
- **Responsive Dual Video Feeds**: Selects `desktop_video_url` (16:9 landscape) on tablet/desktop viewports (`>= 768px`) and `mobile_video_url` (9:16 portrait) on mobile viewports (`< 768px`) using `window.matchMedia('(max-width: 767px)')`.
- **Fallback & Reduced Motion**: Always renders a static optimized poster fallback underneath (`media:cinematic_hero_desktop` / `media:cinematic_hero_mobile` generated locally under `src/assets/images/`). Automatically respects `prefers-reduced-motion: reduce` by displaying the crisp static poster without autoplaying video.
- **WCAG Transport & Audio Controls**: Muted autoplay by default (`muted`, `playsInline`, `preload="metadata"`), paired with accessible Play/Pause (`aria-pressed`) and Sound On/Muted toggles.
- **Editorial CTAs**:
  - `Explore Collection` (`/shop` or linked product/category target)
  - `Discover Our Story` (smoothly scrolls to `#brand-story`)
  - `Ask LIZA` (opens the LIZA AI Voice & Concierge overlay)

## 3. Attribution & Conversion Tracking
- Rendering an active campaign automatically logs a session-deduplicated `impression` via `POST /api/v1/campaigns/:id/track`.
- Clicking any hero CTA records a `click` event and stores the active campaign ID in `sessionStorage` (`sk_attributed_campaign`).
- Completing checkout from `CartDrawer` or `CartCheckoutView` sends `attributedCampaignId` in `POST /api/v1/orders`, incrementing `conversions_count` and `attributed_revenue_bdt` server-side inside the order transaction.
