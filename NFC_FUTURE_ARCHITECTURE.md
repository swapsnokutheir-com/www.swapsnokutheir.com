# SWAPNO KUTHEIR — Future NFC & Physical Smart Card Architecture

> **Status**: **Future Capability / Architecture Ready**. Physical / NFC smart card ordering is disabled by default (`site_settings.physical_card_ordering_enabled = '0'`) and clearly badged as a future-ready capability across both Customer and Admin interfaces.

## 1. Data Model (`physical_cards` in `migrations/0001_init.sql`)
- `id`: Primary identifier (`pcd_...`)
- `membership_id`: Foreign key to `memberships(id)`
- `card_material`: `'pvc' | 'metal' | 'nfc_smart'`
- `card_status`: `'requested' | 'in_production' | 'dispatched' | 'active' | 'deactivated' | 'lost_replaced'`
- `nfc_token_hash`: SHA-256 hash of a high-entropy 24-byte `sknfc_...` cryptographic tag payload (`generateNfcVerificationTokenHash()`). Raw NFC secrets are never persisted in plaintext.
- `card_last4`: Last 4 uppercase characters of the token reference for support identification.
- `shipping_address`, `courier_tracking`, `is_future_capability_order` (1), `activated_at`, `deactivated_at`

## 2. Administrative Feature Gate
- **Setting**: `site_settings.physical_card_ordering_enabled` defaults to `'0'` (Paused / Future Capability).
- **Toggle Route**: `PUT /api/v1/admin/membership/settings` (`FULL_ADMIN_ROLES` + MFA required).
- When disabled (`'0'`), `POST /api/v1/membership/physical-cards/request` returns HTTP `403`, preventing unapproved physical fulfillment requests while keeping database tables, member card previews, and admin inspection workflows intact.

## 3. Card Fulfillment & Lost/Replacement Workflow
1. **Request**: When enabled by ownership, an active member submits `POST /api/v1/membership/physical-cards/request` (`pvc`, `metal`, or `nfc_smart`), generating a unique hashed NFC credential (`requested`).
2. **Atelier Lifecycle**: Administrators update production, courier tracking, and activation status via `PATCH /api/v1/admin/membership/physical-cards/:id` (`requested -> in_production -> dispatched -> active`). Setting status to `deactivated` or `lost_replaced` clears `nfc_token_hash` and stamps `deactivated_at`.
3. **Lost Card Invalidation & Replacement**: Customers invoke `POST /api/v1/membership/physical-cards/:id/report-lost`, which atomically marks the compromised card `lost_replaced` (`nfc_token_hash = NULL`) and queues a replacement card with a newly minted cryptographic credential.
