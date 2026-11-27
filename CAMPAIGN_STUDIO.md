# SWAPNO KUTHEIR — Admin Campaign Video Studio

## 1. Overview
The Admin Campaign Video Studio is integrated into **ASTRA Intelligence Studio** (`src/components/AstraIntelligenceStudio.tsx`) as Module `O` (`campaign_studio`, component `src/components/CampaignStudioModule.tsx`). It empowers administrators and content managers (`CMS_MANAGER_ROLES` + MFA verification) to manage full-bleed homepage campaign films without modifying source code or exposing storage secrets.

## 2. Database Schema (`migrations/0001_init.sql`)
Table: `cinematic_campaigns`
- **Identity & Copy**: `id`, `title_en`, `title_bn`, `subtitle_en`, `subtitle_bn`, `eyebrow_en`, `eyebrow_bn`
- **Responsive Media Assets**: `desktop_video_url`, `mobile_video_url`, `desktop_poster_url`, `mobile_poster_url`, `thumbnail_url`
- **Call-to-Action & Linking**: `cta_primary_label_en/bn`, `cta_primary_url`, `cta_secondary_label_en/bn`, `cta_secondary_url`, `cta_liza_label_en/bn`, `linked_target_type` (`all | collection | category | product`), `linked_target_slug`
- **Scheduling & Display**: `starts_at`, `ends_at`, `sort_order`, `enabled`
- **Attribution Telemetry**: `impressions_count`, `clicks_count`, `conversions_count`, `attributed_revenue_bdt`

## 3. Capabilities
1. **Desktop & Mobile Media Upload**:
   - Endpoint: `POST /api/v1/admin/campaigns/upload-media` (`saveCampaignMediaUpload` in `src/server/membership.ts`).
   - Supports MP4/WebM videos (up to 25 MB) and JPEG/PNG/WebP posters/thumbnails (up to 6 MB).
   - Validates MIME type, binary magic bytes (`PNG`, `JPEG`, `WebM`, `MP4 ftyp`), and enforces strict canonical path confinement under `public/uploads/campaigns/`.
   - Served statically from `/uploads` with `X-Content-Type-Options: nosniff`.
2. **Scheduling & Targeting**:
   - Optional ISO start and end timestamps evaluated by `GET /api/v1/storefront/home-config` and `GET /api/v1/campaigns/active`.
   - Links campaigns to specific products, categories, or collections.
3. **Preview, Reordering & Toggle**:
   - Live modal preview switcher toggling between **16:9 Desktop** and **9:16 Mobile** framing.
   - Instant `enabled` toggle (`PATCH /api/v1/admin/campaigns/:id`) and drag-free position reordering (`POST /api/v1/admin/campaigns/reorder`).
4. **Live Conversion Analytics**:
   - Tracks `impressions_count`, `clicks_count`, `conversions_count`, and `attributed_revenue_bdt` per campaign.
