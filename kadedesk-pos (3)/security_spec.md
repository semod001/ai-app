# KadeDesk POS Security Specification

## 1. Data Invariants
1. **Store Ownership**: A `/stores/{storeId}` document can only be read or written by the authenticated, email-verified user whose `request.auth.uid == storeId` and `ownerId == storeId`.
2. **Subcollection Master Gate**: Every category, product, order, order item, customer, held order, and held order item belongs to a parent `/stores/{storeId}` document. Access requires `storeId == request.auth.uid` and `existing` / `existsAfter` verification of the parent store (and parent order/heldOrder for line items).
3. **Immutable Audit Fields**: `ownerId` and `createdAt` can never be mutated after creation. `createdAt` and `updatedAt` must equal `request.time`.
4. **Order Terminal State Locking**: Once an order's `status` transitions to `'refunded'`, no further updates are permitted. Orders cannot be created directly in `'refunded'` status.
5. **PII Isolation**: Customer `phone` and `email` fields reside exclusively inside `/stores/{storeId}/customers/{customerId}`, restricted strictly to `isStoreOwner(storeId)`.
6. **No Unbounded Arrays**: Order line items and held order line items are stored in subcollections (`orders/{orderId}/items/{itemId}` and `heldOrders/{heldOrderId}/items/{itemId}`), preventing unbounded document growth.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-Tenant Store Read/Write**: User B (`uid_b`) attempts to read or write `/stores/uid_a/products/prod_1`. Expected: `PERMISSION_DENIED`.
2. **Unverified Email Bypass**: Authenticated user with `email_verified: false` attempts to create a store or product. Expected: `PERMISSION_DENIED`.
3. **Shadow Ghost Field Injection**: User A creates a Product with an extra field `{ isAdmin: true }` or `{ shadowFlag: "x" }`. Expected: `PERMISSION_DENIED` (`hasOnly` rejection).
4. **Identity Spoofing**: User A creates a Product under `/stores/uid_a/products/p1` with `ownerId: "uid_b"`. Expected: `PERMISSION_DENIED`.
5. **Timestamp Forgery**: User A creates an Order with `createdAt: "2020-01-01T00:00:00Z"` instead of server `request.time`. Expected: `PERMISSION_DENIED`.
6. **ID Poisoning (1KB ID)**: User A attempts to create a product with `productId` of 200 characters or invalid characters (`../etc`). Expected: `PERMISSION_DENIED` (`isValidId`).
7. **Negative Price / Stock Poisoning**: User A attempts to create a Product with `price: -50` or `stock: -1`. Expected: `PERMISSION_DENIED`.
8. **Terminal State Mutation**: User A attempts to update an Order whose `status` is already `'refunded'` back to `'completed'` or change its `total`. Expected: `PERMISSION_DENIED`.
9. **Order Financial Tampering**: User A attempts to update an Order's `total` or `subtotal` during a refund action. Expected: `PERMISSION_DENIED` (`affectedKeys().hasOnly(['status', 'updatedAt'])`).
10. **Orphaned Line Item Creation**: User A attempts to create `/stores/uid_a/orders/nonexistent_order/items/item_1` without creating the parent Order in the same batch. Expected: `PERMISSION_DENIED` (`existsAfter` check).
11. **Customer PII Scrape via List**: User B attempts `list` query on `/stores/uid_a/customers`. Expected: `PERMISSION_DENIED`.
12. **Store Sequence Rollback**: User A attempts to decrement `nextOrderSeq` on `/stores/uid_a` from `15` to `1`. Expected: `PERMISSION_DENIED`.
