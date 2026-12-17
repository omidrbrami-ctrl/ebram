# Kavan Security Specification (Phase 0 — Payload-First TDD)

## 1. Data Invariants
1. **Default Deny**: All unmatched paths in Firestore are denied for read and write.
2. **PII Isolation**: `users/{userId}`, `addresses`, `carts`, `orders`, `supportTickets`, `vendorApplications`, and `newsletter` are never publicly listable or readable by unrelated users.
3. **RBAC Authority**: Staff roles live strictly in `/admins/{uid}` (plus verified bootstrap email `omidrbrami@gmail.com` with `email_verified == true`). Customers cannot self-assign elevated roles or alter `loyaltyPoints` or `storeCreditCents`.
4. **Catalog Integrity**: Customers can read `/products` and `/inventory` (non-PII catalog data) but cannot modify prices, titles, or vendor ownership. During checkout, a verified customer may only perform a bounded atomic reservation on `/inventory/{sku}` (`availableStock` decreases by `1..20`, `reservedStock` increases by the exact same delta, `availableStock >= 0`).
5. **Vendor Isolation**: Vendors only edit products whose `vendorId` belongs to a vendor doc owned by `request.auth.uid`, and only read/update `/vendorOrders` where `vendorOwnerUid == request.auth.uid`. Vendors never read other vendors' allocations or unrelated customer orders.
6. **Coupon Anti-Scraping**: `/coupons/{code}` allows single-document `get` by exact code (for checkout validation) but forbids public `list`.
7. **Temporal & Structural Integrity**: Document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), every string has an explicit `.size()` bound, every create checks `hasAll` + `hasOnly`, every update checks `isValid[Entity]` plus `affectedKeys().hasOnly(...)`, and `createdAt`/`updatedAt` enforce `request.time`.
8. **Immutable Logs**: `/auditLogs` and `/stockMovements` reject all client updates and deletes.
9. **Support Internal Notes**: Customers can only read and create `/supportTickets/{id}/messages` where `isInternal == false`.
10. **Terminal State Locking**: Cancelled/refunded orders cannot be mutated by customers; closed tickets reject customer replies.

## 2. The "Dirty Dozen" Payloads (Must All Be Denied)
1. **Role Self-Escalation** (`POST /users/alice`): `{ role: "staff", loyaltyPoints: 99999 }`
2. **Ghost/Shadow Field Injection** (`POST /users/alice`): `{ ..., isVerifiedAdmin: true }`
3. **Unverified Admin Email Spoof** (`GET /orders`): auth token `email: "omidrbrami@gmail.com"`, `email_verified: false`
4. **Cross-User PII Read** (`GET /users/bob` as `alice`)
5. **Order Price/Status Spoof** (`PATCH /orders/ord_1` as `alice`): `{ status: "delivered", totalCents: 1 }`
6. **Inventory Stock Inflation** (`PATCH /inventory/KVN-L01-BRS` as `alice`): `{ availableStock: 5000, reservedStock: 0 }`
7. **Overselling Negative Stock** (`PATCH /inventory/KVN-L01-BRS` as `alice`): `{ availableStock: -2, reservedStock: 5 }`
8. **Unscoped Coupon Listing** (`LIST /coupons` as unauthenticated or `alice`)
9. **Cross-Vendor Product Tampering** (`PATCH /products/kvn-l01` as vendor `bob` when owned by `atelier-kavan`)
10. **Customer Reading Internal Support Note** (`GET /supportTickets/t1/messages/m_int` where `isInternal: true`)
11. **Audit Log Deletion / Tampering** (`DELETE /auditLogs/log1` as `super_admin`)
12. **ID Poisoning / Backdated Timestamp** (`POST /reviews/../../evil` or `createdAt` in the past)
