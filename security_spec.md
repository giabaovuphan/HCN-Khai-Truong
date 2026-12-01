# Security Specification — HCN Khai trương & Quầy Takeaway (Firestore)

## 1. Data Invariants
1. **Verified Identity Only**: Every read and write requires `request.auth != null && request.auth.token.email_verified == true`.
2. **5-Tier Hierarchical RBAC & No Self-Assigned Roles**:
   - Tiers: `admin` (Quản trị) -> `owner` (Owner) -> `chain_manager` / legacy `manager` (Quản lý chuỗi) -> `store_manager` (Quản lý cửa hàng, scoped strictly by `assignedKioskIds`) -> `staff` (Nhân viên).
   - Non-admin users cannot create `/admins/{uid}`, create or modify `/staffProfiles` roles, or elevate `/members/{uid}.role` without a matching Admin-issued `/emailInvites/{inviteId}`.
3. **Store Manager Kiosk Isolation**: A `store_manager` can manage and read `/takeawayKiosks/{kioskId}`, `/kioskShifts`, `/kioskAttendances`, and `/kioskFeedbacks` ONLY when `kioskId` is present in their authoritative `/members/{uid}.assignedKioskIds` (and in `managerUids` for list queries). Unassigned kiosks return `PERMISSION_DENIED`.
4. **Self-Only Attendance & Notice Acknowledgment**: Every `/kioskAttendances/{attendanceId}` record requires `incoming().userUid == request.auth.uid`, `incoming().userId == memberStaffId()`, `noticeAcknowledged == true`, server-enforced `checkInAt == request.time`, and an existing matching `/kioskShifts/{shiftId}` for that user and kiosk. Staff cannot check in/out on behalf of another user.
5. **PII Isolation**: `phone` and `email` live strictly in `/staffPrivate/{staffId}`, `/emailInvites/{inviteId}`, and `/joinRequests/{uid}`, readable only by Admins or the owning verified user.
6. **Orphan Prevention & Atomic Consistency**: Assignments reference existing/atomic `/openings/{openingId}` and `/staffProfiles/{userId}`; kiosk shifts reference existing `/takeawayKiosks/{kioskId}` and `/staffProfiles/{userId}`.
7. **Terminal State Locking**: Once an `/openings/{openingId}` reaches `status: "cancelled"`, non-admin managers cannot mutate it; once a `/kioskAttendances/{attendanceId}` has `checkOutAt != null`, staff cannot overwrite check-in/out fields.
8. **Temporal & Author Integrity**: `createdAt == request.time`, `updatedAt == request.time`, and immutable fields (`createdAt`, `createdByUid`, `userUid`, `authorUid`, `kioskId`, `shiftId`) cannot be changed on update.
9. **Zero-Trust Query Enforcement**: Every `allow list` rule evaluates `resource.data` against `request.auth.uid` or `isBootstrapAdmin()` without performing `get()` or `exists()` reads on the 4 new Takeaway collections.

## 2. Adversarial Payloads ("Dirty Dozen+")
1. Unverified Admin Email Spoof -> `PERMISSION_DENIED`.
2. Self-Admin Escalation (`/admins/{uid}`) -> `PERMISSION_DENIED`.
3. Shadow Field Injection (`isApproved: true`) -> `PERMISSION_DENIED`.
4. PII Scrape on `/staffPrivate` -> `PERMISSION_DENIED`.
5. Blanket List Query by External Stranger -> `PERMISSION_DENIED`.
6. Privilege Escalation via `/members` claim -> `PERMISSION_DENIED`.
7. Staff Mutating Opening Shift Date/Session -> `PERMISSION_DENIED`.
8. Notification Forgery (`actorUid` Spoof) -> `PERMISSION_DENIED`.
9. Orphaned Assignment Creation -> `PERMISSION_DENIED`.
10. Cancelled Opening Tampering -> `PERMISSION_DENIED`.
11. Timestamp Forgery & Immutable Field Mutation -> `PERMISSION_DENIED`.
12. ID Poisoning (>128 chars or path traversal chars) -> `PERMISSION_DENIED`.
13. Dangerous `mapsUrl` Scheme (`javascript:alert(1)`) -> `PERMISSION_DENIED`.
14. Staff Notification Type Spoofing -> `PERMISSION_DENIED`.
15. Staff Response on Cancelled Opening -> `PERMISSION_DENIED`.
16. **Store Manager Cross-Kiosk Mutation**: `store_manager` assigned to `ksk_1` attempts to create/update a shift or resolve feedback for `ksk_2` -> `PERMISSION_DENIED`.
17. **Proxy Attendance Check-in Spoof**: Staff A attempts to create `/kioskAttendances/{id}` with `userId: "usr_staff_b"` or `noticeAcknowledged: false` -> `PERMISSION_DENIED`.
18. **Staff Closing Own Feedback**: Staff attempts to update `/kioskFeedbacks/{id}` to `status: "resolved"` -> `PERMISSION_DENIED`.
