# Firestore Security Specification — Swapno Kutheir

## Phase 0: Data Invariants
1. **Identity Integrity**: Every document under `/users/{userId}` and its subcollections (`private`, `wishlist`, `sheetSyncLogs`) must match `request.auth.uid == userId` and have `request.auth.token.email_verified == true` for writes.
2. **Master Gate**: Subcollection documents (`/users/{userId}/wishlist/{itemId}`, `/users/{userId}/sheetSyncLogs/{logId}`, `/users/{userId}/private/{docId}`) cannot exist without an existing parent `/users/{userId}` document whose `.data.uid == userId`.
3. **PII Isolation**: Email, phone, and address fields are strictly excluded from `/users/{userId}` and isolated inside `/users/{userId}/private/info`, accessible only to the verified owner or bootstrapped admin (`redbird.inc.com.bd@gmail.com` with `email_verified == true` or `/admins/$(uid)`).
4. **Immutable Ownership & Timestamps**: `uid`, `ownerUid`, and `createdAt` / `addedAt` / `syncedAt` are validated against `request.auth.uid` and `request.time` on creation and cannot be mutated afterwards.
5. **Strict Key & Volumetric Bounds**: All writes validate `keys().hasAll(...) && keys().hasOnly(...)`, regex guards on IDs/slugs (`^[a-zA-Z0-9_\-]+$`, `^[a-z0-9\-]+$`), numeric bounds (`priceBdt >= 0`, `rowCount >= 0 && rowCount <= 10000`), and `.size()` limits on every string field.

## The "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. **Identity Spoofing on User Create**: `uid: "victim_uid"` while authenticated as `"attacker_uid"` at `/users/attacker_uid`.
2. **Unverified Email Write**: Valid `WishlistItem` payload sent with `request.auth.token.email_verified == false`.
3. **Shadow Ghost Field Injection**: `UserProfile` create/update containing extra field `"isAdmin": true` or `"role": "owner"`.
4. **Oversized ID Poisoning**: Document path `/users/{uid}/wishlist/${"A".repeat(200)}` or invalid characters `../admin`.
5. **Orphaned Subcollection Write**: Creating `/users/{uid}/wishlist/prod_1` when parent `/users/{uid}` does not exist.
6. **Cross-User PII Read**: Authenticated user A reading `/users/{userB}/private/info`.
7. **Blanket List Scraping**: Listing `/users` or `/users/{userB}/wishlist` as non-owner user A.
8. **Spoofed Timestamp**: Creating `WishlistItem` or `SheetSyncLog` with client-forged `addedAt` / `syncedAt` != `request.time`.
9. **Immutable Field Mutation**: Updating `/users/{uid}` to change `createdAt` or `uid`.
10. **Unwhitelisted Partial Update**: Updating `/users/{uid}` with `affectedKeys` containing `createdAt` or `email` (shadow field).
11. **Value Poisoning**: Updating `preferredLang` to `"fr"` (not in `['en', 'bn']`) or `displayName` to 200-char string / boolean.
12. **Admin Escalation**: Writing `/admins/{uid}` directly from client SDK.
