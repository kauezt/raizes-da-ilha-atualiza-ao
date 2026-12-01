# Security Specification — Raízes da Ilha Firestore Rules

## 1. Data Invariants
1. **Default-Deny Catch-All**: All unmatched paths in `/databases/{database}/documents` are denied for both reads and writes.
2. **Verified Identity**: No write operation succeeds without `request.auth != null` and `request.auth.token.email_verified == true`.
3. **Admin Authority**: Public CMS resources (`site_content`, `experience_categories`, `experience_items`, `catalog_items`, `digital_menus`, `restaurants`) are readable only when published/active (or by an admin) and writable **only** by verified admins (`kauezt1@gmail.com` with `email_verified == true`, or a UID listed in `/admins/{uid}`). `restaurants` public documents omit `adminEmails` PII.
4. **PII Isolation**: `users/{userId}`, `admins/{adminId}`, and `quote_requests/{quoteId}` are strictly restricted to the owning `request.auth.uid` or an admin. Public visitors cannot read or list any PII.
5. **Path & Schema Integrity**: Every document ID must match `^[a-zA-Z0-9_-]+$` (`<= 128` chars), every document enforces `keys().hasAll(...)` + `keys().hasOnly(...)` on creation and `affectedKeys().hasOnly(...)` on update, `createdAt`/`updatedBy` are immutable, and timestamps must equal `request.time`.
6. **Experience Parent Integrity**: Creating an `experience_items/{itemId}` document verifies `exists(/databases/$(database)/documents/experience_categories/$(incoming().categoryId))` or allows bootstrapped seeding when valid categoryId enum (`roteiros`, `gastronomia`, `cultura`, `natureza`) is provided alongside `isAdmin()`.
7. **Terminal Status Lock**: `quote_requests` transitions from `status == 'completed'` are locked for non-admin users.

## 2. "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated CMS Write**: Write to `/site_content/settings` with `request.auth == null`.
2. **Non-Admin CMS Write**: Signed-in verified visitor (`visitor@example.com`) attempting `create`/`update`/`delete` on `/experience_items/item-1`.
3. **Unverified Admin Email Spoof**: User with `email == 'kauezt1@gmail.com'` and `email_verified == false` attempting to update `/site_content/settings`.
4. **Self-Assigned Admin Escalation**: Visitor trying to write `/admins/{uid}` or set `role: 'admin'` in `/users/{uid}`.
5. **Ghost / Shadow Field Injection**: Authenticated user updating `/users/{uid}` with an extra undeclared field `isVerified: true` or `credits: 9999`.
6. **ID Poisoning**: Creating `/experience_items/bad$id/../../../etc` or an ID exceeding 128 chars.
7. **PII Blanket Read**: Signed-in non-admin user calling `get` or `list` on `/users/other-uid` or `/quote_requests` of another user.
8. **Client Timestamp Forgery**: Creating or updating a document with `createdAt` or `updatedAt` in the past instead of `request.time`.
9. **Immutable Field Tampering**: Updating `userId` or `createdAt` on `/quote_requests/{quoteId}` or `/users/{userId}`.
10. **Terminal State Bypass**: Visitor trying to modify a `/quote_requests/{quoteId}` whose `existing().status == 'completed'`.
11. **Array & String Bloat (Denial of Wallet)**: Writing >12 elements in `fotos` array or strings exceeding `maxLength`.
12. **Unpublished Data Scraping**: Unauthenticated visitor querying `experience_items` or `catalog_items` with `ativo == false`.
