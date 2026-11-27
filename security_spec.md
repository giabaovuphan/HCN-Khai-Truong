# Security Specification — HCN Khai trương (Firestore)

## 1. Data Invariants
1. **Verified Identity Only**: Every read and write requires `request.auth != null && request.auth.token.email_verified == true`.
2. **No Self-Assigned Roles**: Non-admin users cannot create `/admins/{uid}`, create or modify `/staffProfiles`, or elevate `/members/{uid}.role` without a matching Admin-issued `/emailInvites/{inviteId}` whose `email == request.auth.token.email`.
3. **PII Isolation**: `phone` and `email` are never stored in `/staffProfiles`, `/openings`, or `/assignments`; they live strictly in `/staffPrivate/{staffId}`, `/emailInvites/{inviteId}`, and `/joinRequests/{uid}`, readable only by Admins or the owning verified user.
4. **Orphan Prevention & Atomic Consistency**: Every `/assignments/{assignmentId}` must reference an existing or atomically created `/openings/{openingId}` and `/staffProfiles/{userId}` via `existsAfter()`.
5. **Terminal State Locking**: Once an `/openings/{openingId}` reaches `status: "cancelled"`, non-admin managers cannot mutate it; only Admins may override or delete.
6. **Temporal & Author Integrity**: `createdAt == request.time` and `createdByUid == request.auth.uid` on creation; `createdAt` and `createdByUid` are immutable on update; `updatedAt == request.time` on update.
7. **Zero-Trust Query Enforcement**: Every `allow list` rule evaluates `resource.data` against `request.auth.uid` or `isBootstrapAdmin()` without performing `get()` or `exists()` reads.
8. **Strict Key & Size Bounds**: Every document enforces `keys().hasAll(...)` and `keys().hasOnly(...)` and strict `.size()` bounds on strings and `teamUids` arrays (`<= 100`).

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Unverified Email Admin Spoof**: Token has `email: "giabao.vuphan@gmail.com"` with `email_verified: false` reading `/staffProfiles` -> `PERMISSION_DENIED`.
2. **Self-Admin Escalation**: Non-admin authenticated user creates `/admins/{uid}` with `{ uid, createdBy: uid, createdAt: serverTimestamp }` -> `PERMISSION_DENIED`.
3. **Shadow Field Injection on Opening**: Manager creates `/openings/op_test` including extra ghost field `isApproved: true` -> `PERMISSION_DENIED`.
4. **PII Scrape on Staff Private Info**: Staff member reads `/staffPrivate/usr_mgr_1` owned by someone else -> `PERMISSION_DENIED`.
5. **Blanket List Query on Openings**: Uninvited external Google user queries `collection('openings')` -> `PERMISSION_DENIED`.
6. **Privilege Escalation via Member Claim**: Staff user creates `/members/{uid}` with `role: "admin"` without matching `emailInvites` -> `PERMISSION_DENIED`.
7. **Staff Mutating Shift Date/Session**: Assigned staff updates `/assignments/{id}` attempting to change `workDate` or `session` instead of `confirmationStatus`/`busyNote`/`updatedAt` -> `PERMISSION_DENIED`.
8. **Notification Forgery (`actorUid` Spoof)**: User creates `/notifications/{id}` with `actorUid` set to someone else's UID -> `PERMISSION_DENIED`.
9. **Orphaned Assignment Creation**: Manager creates `/assignments/{id}` pointing to non-existent `openingId: "op_missing"` -> `PERMISSION_DENIED`.
10. **Cancelled Opening Tampering**: Manager updates `/openings/{id}` whose existing `status == "cancelled"` -> `PERMISSION_DENIED`.
11. **Timestamp Forgery & Immutable Field Mutation**: Manager updates `/openings/{id}` with client-backdated `updatedAt` or modified `createdAt` -> `PERMISSION_DENIED`.
12. **Resource Exhaustion / ID Poisoning**: Authenticated user attempts write to `/openings/` with a 200-char ID or invalid characters `op/../evil` -> `PERMISSION_DENIED`.
13. **Dangerous `mapsUrl` Scheme Rejection**: Manager creates `/openings/{id}` with `mapsUrl: "javascript:alert(1)"` -> `PERMISSION_DENIED`.
14. **Staff Notification Type Spoofing**: Non-manager staff creates `/notifications/{id}` with `type: "assigned"` instead of `staff_response` -> `PERMISSION_DENIED`.
15. **Staff Response on Cancelled Opening**: Staff updates `/assignments/{id}` whose parent `/openings/{openingId}` has `status == "cancelled"` -> `PERMISSION_DENIED`.

