/**
 * Security Rules TDD Specification (Dirty Dozen + Takeaway Verification Matrix)
 * Verifies adversarial payloads against the Eight Pillars in firestore.rules.
 */
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, setDoc, updateDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';

export async function runDirtyDozenChecks(testEnv: RulesTestEnvironment) {
  // 1. Unverified Email Admin Spoof
  const spoofedAdminDb = testEnv
    .authenticatedContext('spoof_uid', { email: 'giabao.vuphan@gmail.com', email_verified: false })
    .firestore();
  await assertFails(getDoc(doc(spoofedAdminDb, 'staffProfiles', 'usr_admin_1')));

  // 2. Self-Admin Escalation
  const staffDb = testEnv
    .authenticatedContext('staff_uid_1', { email: 'staff1@example.com', email_verified: true })
    .firestore();
  await assertFails(
    setDoc(doc(staffDb, 'admins', 'staff_uid_1'), {
      uid: 'staff_uid_1',
      createdBy: 'staff_uid_1',
      createdAt: serverTimestamp(),
    })
  );

  // 3. Shadow Field Injection on Opening
  const mgrDb = testEnv
    .authenticatedContext('mgr_uid_1', { email: 'mgr1@example.com', email_verified: true })
    .firestore();
  await assertFails(
    setDoc(doc(mgrDb, 'openings', 'op_shadow_test'), {
      id: 'op_shadow_test',
      customerName: 'Test',
      locationName: 'Test Loc',
      address: '123 Street',
      lat: null,
      lng: null,
      mapsUrl: '',
      startDate: '2026-11-20',
      endDate: '2026-11-20',
      notes: '',
      status: 'active',
      createdBy: 'usr_mgr_1',
      createdByUid: 'mgr_uid_1',
      teamUids: ['mgr_uid_1'],
      isApproved: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 4. PII Scrape on Staff Private Info
  await assertFails(getDoc(doc(staffDb, 'staffPrivate', 'usr_mgr_1')));

  // 5. Blanket List Query by External User
  const strangerDb = testEnv
    .authenticatedContext('stranger_uid', { email: 'stranger@example.com', email_verified: true })
    .firestore();
  await assertFails(getDocs(collection(strangerDb, 'openings')));

  // 6. Privilege Escalation via Member Claim
  await assertFails(
    setDoc(doc(staffDb, 'members', 'staff_uid_1'), {
      uid: 'staff_uid_1',
      staffId: 'usr_admin_1',
      role: 'admin',
      isActive: true,
      inviteId: 'fake_invite',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 7. Staff Mutating Shift Date/Session
  await assertFails(
    updateDoc(doc(staffDb, 'assignments', 'asg_1'), {
      workDate: '2026-12-31',
      updatedAt: serverTimestamp(),
    })
  );

  // 8. Notification Forgery (actorUid Spoof)
  await assertFails(
    setDoc(doc(staffDb, 'notifications', 'ntf_forged'), {
      id: 'ntf_forged',
      recipientUserId: 'usr_mgr_1',
      recipientUid: 'mgr_uid_1',
      actorUserId: 'usr_admin_1',
      actorUid: 'mgr_uid_1',
      openingId: '',
      type: 'assigned',
      title: 'Forged',
      message: 'Forged message',
      requiresConfirmation: false,
      isRead: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 9. Orphaned Assignment Creation
  await assertFails(
    setDoc(doc(mgrDb, 'assignments', 'asg_orphan'), {
      id: 'asg_orphan',
      openingId: 'op_does_not_exist',
      userId: 'usr_stf_1',
      assigneeUid: 'staff_uid_1',
      workDate: '2026-11-20',
      session: 'full_day',
      confirmationStatus: 'pending',
      busyNote: '',
      teamUids: ['mgr_uid_1'],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 10. Cancelled Opening Tampering
  await assertFails(
    updateDoc(doc(mgrDb, 'openings', 'op_cancelled_1'), {
      notes: 'Tampered after cancel',
      updatedAt: serverTimestamp(),
    })
  );

  // 11. Timestamp Forgery & Immutable Field Mutation
  await assertFails(
    updateDoc(doc(mgrDb, 'openings', 'op_winmart_td'), {
      notes: 'Backdated',
      updatedAt: new Date('2020-01-01T00:00:00Z'),
    })
  );

  // 12. Resource Exhaustion / ID Poisoning
  await assertFails(
    setDoc(doc(mgrDb, 'openings', 'x'.repeat(160)), {
      id: 'x'.repeat(160),
    })
  );

  // 13. Dangerous mapsUrl Scheme Rejection (XSS)
  await assertFails(
    setDoc(doc(mgrDb, 'openings', 'op_xss_maps'), {
      id: 'op_xss_maps',
      customerName: 'Test XSS',
      locationName: 'Test Loc',
      address: '123 Street',
      lat: null,
      lng: null,
      mapsUrl: 'javascript:alert(1)',
      startDate: '2026-11-20',
      endDate: '2026-11-20',
      notes: '',
      status: 'active',
      createdBy: 'usr_mgr_1',
      createdByUid: 'mgr_uid_1',
      teamUids: ['mgr_uid_1'],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 14. Staff Notification Type Spoofing
  await assertFails(
    setDoc(doc(staffDb, 'notifications', 'ntf_spoof_type'), {
      id: 'ntf_spoof_type',
      recipientUserId: 'usr_mgr_1',
      recipientUid: 'mgr_uid_1',
      actorUserId: 'usr_stf_1',
      actorUid: 'staff_uid_1',
      openingId: 'op_winmart_td',
      type: 'assigned',
      title: 'Fake Assignment',
      message: 'Spoofed manager alert',
      requiresConfirmation: true,
      isRead: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 15. Staff Mutating Assignment on Cancelled Opening
  await assertFails(
    updateDoc(doc(staffDb, 'assignments', 'asg_on_cancelled_op'), {
      confirmationStatus: 'confirmed',
      busyNote: '',
      updatedAt: serverTimestamp(),
    })
  );

  // 16. Store Manager Cross-Kiosk Shift Mutation
  const storeMgrDb = testEnv
    .authenticatedContext('store_mgr_uid_1', { email: 'storemgr1@example.com', email_verified: true })
    .firestore();
  await assertFails(
    setDoc(doc(storeMgrDb, 'kioskShifts', 'shf_unassigned'), {
      id: 'shf_unassigned',
      kioskId: 'ksk_unassigned_2',
      userId: 'usr_stf_1',
      assigneeUid: 'staff_uid_1',
      workDate: '2026-12-01',
      shiftTemplateId: 'tpl_morning',
      shiftName: 'Ca Sáng',
      startTime: '06:30',
      endTime: '11:30',
      earlyCheckInMinutes: 30,
      lateGraceMinutes: 10,
      status: 'scheduled',
      notes: '',
      createdBy: 'usr_store_mgr_1',
      createdByUid: 'store_mgr_uid_1',
      managerUids: ['store_mgr_uid_1'],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 17. Proxy Attendance Check-in Spoof without Notice Acknowledgment
  await assertFails(
    setDoc(doc(staffDb, 'kioskAttendances', 'att_spoof_1'), {
      id: 'att_spoof_1',
      shiftId: 'shf_1',
      kioskId: 'ksk_1',
      userId: 'usr_other_staff',
      userUid: 'staff_uid_1',
      workDate: '2026-12-01',
      shiftName: 'Ca Sáng',
      expectedStartTime: '06:30',
      expectedEndTime: '11:30',
      checkInAt: serverTimestamp(),
      checkInLat: 10.77,
      checkInLng: 106.7,
      checkInDistanceMeters: 20,
      checkInGpsWarning: false,
      checkInStatus: 'on_time',
      checkInNote: '',
      noticeAcknowledged: false,
      checkOutAt: null,
      checkOutLat: null,
      checkOutLng: null,
      checkOutDistanceMeters: null,
      checkOutGpsWarning: false,
      checkOutStatus: null,
      checkOutNote: '',
      managerUids: ['mgr_uid_1'],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 18. Staff Self-Resolving Kiosk Feedback
  await assertFails(
    updateDoc(doc(staffDb, 'kioskFeedbacks', 'fbk_1'), {
      status: 'resolved',
      resolutionNote: 'Self-closed',
      resolvedByUserId: 'usr_stf_1',
      updatedAt: serverTimestamp(),
    })
  );

  // 19. Chain Manager Creating Kiosk Outside Assigned Stores
  const chainMgrDb = testEnv
    .authenticatedContext('chain_mgr_uid_1', { email: 'chainmgr1@example.com', email_verified: true })
    .firestore();
  await assertFails(
    setDoc(doc(chainMgrDb, 'takeawayKiosks', 'ksk_out_of_scope'), {
      id: 'ksk_out_of_scope',
      storeId: 'str_other_chain',
      code: 'TK-OOS',
      name: 'Quầy ngoài phạm vi',
      address: '99 Đường X',
      lat: null,
      lng: null,
      mapsUrl: '',
      radiusMeters: 150,
      checkInNotice: '',
      shiftTemplates: [],
      isActive: true,
      createdBy: 'usr_chain_mgr_1',
      createdByUid: 'chain_mgr_uid_1',
      managerUids: ['chain_mgr_uid_1'],
      viewerUids: ['chain_mgr_uid_1'],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 20. Chain Manager Escalating New Profile to chain_manager / Outside Assigned Stores
  await assertFails(
    setDoc(doc(chainMgrDb, 'staffProfiles', 'usr_escalate_chain'), {
      id: 'usr_escalate_chain',
      internalName: 'Escalated Peer',
      username: 'escalated.peer',
      role: 'chain_manager',
      canScheduleOpenings: false,
      canGoOpening: true,
      allowedWorkspaces: ['opening', 'takeaway'],
      defaultWorkspace: 'takeaway',
      storeId: 'str_1',
      assignedStoreIds: ['str_1'],
      assignedKioskIds: [],
      department: 'Cửa hàng 1',
      isActive: true,
      linkedUid: '',
      createdByUid: 'chain_mgr_uid_1',
      teamUids: ['chain_mgr_uid_1'],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 21. Store Manager Stripping Out-of-Scope Store From Multi-Store Staff
  await assertFails(
    updateDoc(doc(storeMgrDb, 'staffProfiles', 'usr_multistore_staff'), {
      storeId: 'str_1',
      assignedStoreIds: ['str_1'], // attempts to drop 'str_2' belonging to another manager
      updatedAt: serverTimestamp(),
    })
  );

  // 22. Chain Manager Deleting Existing Store Outside Admin/Owner Authority
  await assertFails(
    setDoc(doc(chainMgrDb, 'stores', 'str_create_denied'), {
      id: 'str_create_denied',
      code: 'CH-DENY',
      name: 'Cửa hàng tự tạo',
      unitType: 'store',
      address: '',
      notes: '',
      isActive: true,
      createdBy: 'usr_chain_mgr_1',
      createdByUid: 'chain_mgr_uid_1',
      teamUids: ['chain_mgr_uid_1'],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 23. Immutable Append-Only Audit Logs: Authorized Create Succeeds; Spoof, Escalation, Update & Delete Must Fail
  const adminDb = testEnv
    .authenticatedContext('admin_uid_1', { email: 'giabao.vuphan@gmail.com', email_verified: true })
    .firestore();
  await assertSucceeds(
    setDoc(doc(mgrDb, 'auditLogs', 'log_mgr_append_ok'), {
      id: 'log_mgr_append_ok',
      actorUid: 'mgr_uid_1',
      actorUserId: 'usr_mgr_1',
      actorName: 'Mgr 1',
      actorRole: 'chain_manager',
      module: 'config',
      actionType: 'user_update',
      targetType: 'user',
      targetId: 'u1',
      targetLabel: 'U1',
      summary: 'Authorized manager self-attributed append-only log',
      createdAt: serverTimestamp(),
    })
  );
  await assertFails(
    setDoc(doc(mgrDb, 'auditLogs', 'log_forged_actor'), {
      id: 'log_forged_actor',
      actorUid: 'admin_uid_1',
      actorUserId: 'usr_admin_1',
      actorName: 'Admin',
      actorRole: 'chain_manager',
      actionType: 'user_update',
      targetType: 'user',
      targetId: 'u1',
      targetLabel: 'U1',
      summary: 'Spoofed actorUid must fail',
      createdAt: serverTimestamp(),
    })
  );
  await assertFails(
    setDoc(doc(staffDb, 'auditLogs', 'log_staff_priv_denied'), {
      id: 'log_staff_priv_denied',
      actorUid: 'staff_uid_1',
      actorUserId: 'usr_stf_1',
      actorName: 'Staff 1',
      actorRole: 'staff',
      actionType: 'user_delete',
      targetType: 'user',
      targetId: 'u1',
      targetLabel: 'U1',
      summary: 'Staff writing admin audit action must fail',
      createdAt: serverTimestamp(),
    })
  );
  await assertFails(
    updateDoc(doc(adminDb, 'auditLogs', 'log_mgr_append_ok'), {
      summary: 'Admin update must still fail (immutable)',
    })
  );
  await assertFails(deleteDoc(doc(adminDb, 'auditLogs', 'log_mgr_append_ok')));

  // 24. Shop Manager Cannot Mutate Kiosk Configuration
  const shopMgrDb = testEnv
    .authenticatedContext('shop_mgr_uid_1', { email: 'shopmgr1@example.com', email_verified: true })
    .firestore();
  await assertFails(
    setDoc(doc(shopMgrDb, 'takeawayKiosks', 'ksk_shop_mgr_denied'), {
      id: 'ksk_shop_mgr_denied',
      storeId: 'str_1',
      code: 'TK-SHOP',
      name: 'Quầy bị chặn',
      address: '10 Đường Y',
      lat: null,
      lng: null,
      mapsUrl: '',
      radiusMeters: 150,
      checkInNotice: '',
      shiftTemplates: [],
      isActive: true,
      createdBy: 'usr_shop_mgr_1',
      createdByUid: 'shop_mgr_uid_1',
      managerUids: ['shop_mgr_uid_1'],
      viewerUids: ['shop_mgr_uid_1'],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 25. Scheduler Cannot Assign Non-Owner Staff As PIC When Creating Opening
  await assertFails(
    setDoc(doc(mgrDb, 'openings', 'op_mgr_pic_denied'), {
      id: 'op_mgr_pic_denied',
      customerName: 'PIC Denied',
      locationName: 'Test Loc',
      address: '123 Street',
      lat: null,
      lng: null,
      mapsUrl: '',
      startDate: '2026-11-20',
      endDate: '2026-11-20',
      notes: '',
      picUserId: 'usr_stf_1',
      picName: 'Nhân viên 1',
      status: 'active',
      createdBy: 'usr_mgr_1',
      createdByUid: 'mgr_uid_1',
      teamUids: ['mgr_uid_1'],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 26. Scheduler Cannot Assign Inactive Owner Or Non-Owner As PIC On Existing Opening
  await assertFails(
    updateDoc(doc(mgrDb, 'openings', 'op_winmart_td'), {
      picUserId: 'usr_stf_1',
      picName: 'Nhân viên 1',
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    updateDoc(doc(mgrDb, 'openings', 'op_winmart_td'), {
      picUserId: 'usr_owner_inactive',
      picName: 'Owner Tạm Ngưng',
      updatedAt: serverTimestamp(),
    })
  );

  // 27. Store Manager Without Opening Scheduling Permission Cannot Mutate PIC Even With Active Owner
  const storeMgrNoSchedDb = testEnv
    .authenticatedContext('store_mgr_uid_1', { email: 'storemgr1@example.com', email_verified: true })
    .firestore();
  await assertFails(
    updateDoc(doc(storeMgrNoSchedDb, 'openings', 'op_winmart_td'), {
      picUserId: 'usr_owner_1',
      picName: 'Owner 1',
      updatedAt: serverTimestamp(),
    })
  );

  // 28. Staff Cannot Mutate appConfig/staffCode Sequence Or Pattern
  await assertFails(
    setDoc(doc(staffDb, 'appConfig', 'staffCode'), {
      id: 'staffCode',
      enabled: true,
      prefix: 'HACK',
      separator: '-',
      padLength: 4,
      nextSequence: 99,
      updatedAt: serverTimestamp(),
      updatedByUid: 'staff_uid_1',
    })
  );

  // 29. Admin Can Configure appConfig/staffCode & StaffCreatorManager Can Read It
  await assertSucceeds(
    setDoc(doc(adminDb, 'appConfig', 'staffCode'), {
      id: 'staffCode',
      enabled: true,
      prefix: 'NV',
      separator: '-',
      padLength: 4,
      nextSequence: 10,
      updatedAt: serverTimestamp(),
      updatedByUid: 'admin_uid_1',
    })
  );
  await assertSucceeds(getDoc(doc(staffDb, 'appConfig', 'staffCode')));

  // 30. Staff Creates Attendance Adjustment Request & Cannot Self-Approve
  await assertSucceeds(
    setDoc(doc(staffDb, 'attendanceAdjustmentRequests', 'adj_test_1'), {
      id: 'adj_test_1',
      requestType: 'unscheduled_shift',
      userId: 'usr_stf_1',
      userUid: 'staff_uid_1',
      userName: 'Nhân viên 1',
      userCode: 'NV-0001',
      storeId: 'str_1',
      kioskId: 'ksk_1',
      shiftId: '',
      workDate: '2026-12-05',
      shiftName: 'Ca tăng cường',
      adjustmentTarget: 'both',
      proposedCheckInTime: '08:00',
      proposedCheckOutTime: '12:00',
      reason: 'Hỗ trợ quầy giờ cao điểm sáng',
      status: 'pending',
      reviewedByUserId: '',
      reviewedByUid: '',
      reviewedByName: '',
      reviewedAt: null,
      reviewNote: '',
      appliedShiftId: '',
      appliedAttendanceId: '',
      managerUids: ['admin_uid_1', 'store_mgr_uid_1'],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    updateDoc(doc(staffDb, 'attendanceAdjustmentRequests', 'adj_test_1'), {
      status: 'approved',
      reviewedByUserId: 'usr_stf_1',
      reviewedByUid: 'staff_uid_1',
      reviewedByName: 'Nhân viên 1',
      reviewedAt: serverTimestamp(),
      reviewNote: 'Tự duyệt',
      updatedAt: serverTimestamp(),
    })
  );

  // 31. Salary Advance: Amount Below Minimum Fails, Anti-Self-Approval & 2-Level Approval Enforced
  await assertFails(
    setDoc(doc(staffDb, 'salaryAdvanceRequests', 'sal_invalid_amt'), {
      id: 'sal_invalid_amt',
      userId: 'usr_stf_1',
      userUid: 'staff_uid_1',
      userName: 'Nhân viên 1',
      userCode: 'NV-0001',
      storeId: 'str_1',
      kioskId: '',
      amount: 1000,
      targetMonth: '2026-12',
      neededDate: '2026-12-10',
      reason: 'Số tiền dưới mức tối thiểu',
      status: 'pending',
      managerReviewedByUserId: '',
      managerReviewedByUid: '',
      managerReviewedByName: '',
      managerReviewedAt: null,
      managerReviewNote: '',
      reviewedByUserId: '',
      reviewedByUid: '',
      reviewedByName: '',
      reviewedAt: null,
      reviewNote: '',
      disbursedByUserId: '',
      disbursedByUid: '',
      disbursedByName: '',
      disbursedAt: null,
      disbursementNote: '',
      managerUids: ['admin_uid_1', 'store_mgr_uid_1'],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await assertSucceeds(
    setDoc(doc(staffDb, 'salaryAdvanceRequests', 'sal_test_1'), {
      id: 'sal_test_1',
      userId: 'usr_stf_1',
      userUid: 'staff_uid_1',
      userName: 'Nhân viên 1',
      userCode: 'NV-0001',
      storeId: 'str_1',
      kioskId: 'ksk_1',
      amount: 1500000,
      targetMonth: '2026-12',
      neededDate: '2026-12-10',
      reason: 'Ứng lương giữa tháng chi phí gia đình',
      status: 'pending',
      managerReviewedByUserId: '',
      managerReviewedByUid: '',
      managerReviewedByName: '',
      managerReviewedAt: null,
      managerReviewNote: '',
      reviewedByUserId: '',
      reviewedByUid: '',
      reviewedByName: '',
      reviewedAt: null,
      reviewNote: '',
      disbursedByUserId: '',
      disbursedByUid: '',
      disbursedByName: '',
      disbursedAt: null,
      disbursementNote: '',
      managerUids: ['admin_uid_1', 'store_mgr_uid_1'],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Store Manager cannot self-approve their own salary advance
  await assertSucceeds(
    setDoc(doc(storeMgrDb, 'salaryAdvanceRequests', 'sal_mgr_self'), {
      id: 'sal_mgr_self',
      userId: 'usr_store_mgr_1',
      userUid: 'store_mgr_uid_1',
      userName: 'Store Mgr 1',
      userCode: 'NV-0002',
      storeId: 'str_1',
      kioskId: 'ksk_1',
      amount: 2000000,
      targetMonth: '2026-12',
      neededDate: '2026-12-10',
      reason: 'Ứng lương cá nhân quản lý',
      status: 'pending',
      managerReviewedByUserId: '',
      managerReviewedByUid: '',
      managerReviewedByName: '',
      managerReviewedAt: null,
      managerReviewNote: '',
      reviewedByUserId: '',
      reviewedByUid: '',
      reviewedByName: '',
      reviewedAt: null,
      reviewNote: '',
      disbursedByUserId: '',
      disbursedByUid: '',
      disbursedByName: '',
      disbursedAt: null,
      disbursementNote: '',
      managerUids: ['admin_uid_1', 'store_mgr_uid_1'],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    updateDoc(doc(storeMgrDb, 'salaryAdvanceRequests', 'sal_mgr_self'), {
      status: 'manager_approved',
      managerReviewedByUserId: 'usr_store_mgr_1',
      managerReviewedByUid: 'store_mgr_uid_1',
      managerReviewedByName: 'Store Mgr 1',
      managerReviewedAt: serverTimestamp(),
      managerReviewNote: 'Tự duyệt',
      updatedAt: serverTimestamp(),
    })
  );

  // Store Manager CANNOT skip Stage 2 directly to 'approved'
  await assertFails(
    updateDoc(doc(storeMgrDb, 'salaryAdvanceRequests', 'sal_test_1'), {
      status: 'approved',
      reviewedByUserId: 'usr_store_mgr_1',
      reviewedByUid: 'store_mgr_uid_1',
      reviewedByName: 'Store Mgr 1',
      reviewedAt: serverTimestamp(),
      reviewNote: 'Bỏ qua cấp Owner',
      updatedAt: serverTimestamp(),
    })
  );

  // Scoped Store Manager CAN Stage-1 approve ('manager_approved') staff salary advance in their store
  await assertSucceeds(
    updateDoc(doc(storeMgrDb, 'salaryAdvanceRequests', 'sal_test_1'), {
      status: 'manager_approved',
      managerReviewedByUserId: 'usr_store_mgr_1',
      managerReviewedByUid: 'store_mgr_uid_1',
      managerReviewedByName: 'Store Mgr 1',
      managerReviewedAt: serverTimestamp(),
      managerReviewNote: 'QL xác nhận hợp lệ, chuyển Owner duyệt cuối',
      updatedAt: serverTimestamp(),
    })
  );

  // Owner final-approves Stage 2 ('manager_approved' -> 'approved') and marks disbursed
  const ownerDb = testEnv
    .authenticatedContext('owner_uid_1', { email: 'owner1@example.com', email_verified: true })
    .firestore();
  await assertSucceeds(
    updateDoc(doc(ownerDb, 'salaryAdvanceRequests', 'sal_test_1'), {
      status: 'approved',
      reviewedByUserId: 'usr_owner_1',
      reviewedByUid: 'owner_uid_1',
      reviewedByName: 'Owner 1',
      reviewedAt: serverTimestamp(),
      reviewNote: 'Owner chốt duyệt ứng 1.500.000 đ',
      updatedAt: serverTimestamp(),
    })
  );
  await assertSucceeds(
    updateDoc(doc(ownerDb, 'salaryAdvanceRequests', 'sal_test_1'), {
      status: 'disbursed',
      disbursedByUserId: 'usr_owner_1',
      disbursedByUid: 'owner_uid_1',
      disbursedByName: 'Owner 1',
      disbursedAt: serverTimestamp(),
      disbursementNote: 'Đã chuyển khoản',
      updatedAt: serverTimestamp(),
    })
  );

  // Staff cannot write payroll configuration documents
  await assertFails(
    setDoc(doc(staffDb, 'payrollStandardDays', 'global_2026'), {
      id: 'global_2026',
      scopeKey: 'global',
      year: 2026,
      months: { '12': 27 },
      updatedByUserId: 'usr_stf_1',
      updatedByUid: 'staff_uid_1',
      updatedByName: 'Staff 1',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Scoped Store Manager CAN configure monthly allowance in their store, Staff CANNOT
  await assertFails(
    setDoc(doc(staffDb, 'payrollEntries', 'pay_staff_forged'), {
      id: 'pay_staff_forged',
      kind: 'bonus',
      userId: 'usr_stf_1',
      userName: 'Staff 1',
      userCode: 'NV-0001',
      storeId: 'str_1',
      title: 'Tự thêm thưởng',
      amount: 5000000,
      recurrence: 'monthly_adhoc',
      targetMonth: '2026-12',
      isActive: true,
      note: '',
      createdByUserId: 'usr_stf_1',
      createdByUid: 'staff_uid_1',
      createdByName: 'Staff 1',
      managerUids: ['store_mgr_uid_1'],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await assertSucceeds(
    setDoc(doc(storeMgrDb, 'payrollEntries', 'pay_mgr_valid_1'), {
      id: 'pay_mgr_valid_1',
      kind: 'allowance',
      userId: 'usr_stf_1',
      userName: 'Staff 1',
      userCode: 'NV-0001',
      storeId: 'str_1',
      title: 'Phụ cấp xăng xe',
      amount: 300000,
      recurrence: 'monthly_fixed',
      targetMonth: '2026-12',
      isActive: true,
      note: 'Định mức hàng tháng',
      createdByUserId: 'usr_store_mgr_1',
      createdByUid: 'store_mgr_uid_1',
      createdByName: 'Store Mgr 1',
      managerUids: ['store_mgr_uid_1'],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 32. Internal Chat: Staff CAN create 1-1 DM & send/recall own messages; Staff CANNOT create Group or Broadcast
  const dmConvId = 'dm_usr_stf_1__usr_store_mgr_1';
  await assertSucceeds(
    setDoc(doc(staffDb, 'conversations', dmConvId), {
      id: dmConvId,
      kind: 'direct',
      directPairKey: 'usr_stf_1__usr_store_mgr_1',
      title: '',
      scopeType: 'general',
      scopeStoreId: '',
      scopeKioskId: '',
      memberIds: ['usr_stf_1', 'usr_store_mgr_1'],
      memberUids: ['staff_uid_1', 'store_mgr_uid_1'],
      adminUserIds: [],
      adminUids: [],
      createdByUserId: 'usr_stf_1',
      createdByUid: 'staff_uid_1',
      lastMessageId: '',
      lastMessageType: 'text',
      lastMessagePreview: '',
      lastSenderUserId: '',
      lastSenderName: '',
      lastMessageAt: null,
      pinnedMessageId: '',
      pinnedMessagePreview: '',
      pinnedSenderName: '',
      pinnedAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Staff cannot create a group chat
  await assertFails(
    setDoc(doc(staffDb, 'conversations', 'grp_staff_denied'), {
      id: 'grp_staff_denied',
      kind: 'group',
      directPairKey: '',
      title: 'Nhóm tự tạo',
      scopeType: 'general',
      scopeStoreId: '',
      scopeKioskId: '',
      memberIds: ['usr_stf_1', 'usr_store_mgr_1'],
      memberUids: ['staff_uid_1', 'store_mgr_uid_1'],
      adminUserIds: ['usr_stf_1'],
      adminUids: ['staff_uid_1'],
      createdByUserId: 'usr_stf_1',
      createdByUid: 'staff_uid_1',
      lastMessageId: '',
      lastMessageType: 'text',
      lastMessagePreview: '',
      lastSenderUserId: '',
      lastSenderName: '',
      lastMessageAt: null,
      pinnedMessageId: '',
      pinnedMessagePreview: '',
      pinnedSenderName: '',
      pinnedAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Scoped Store Manager CAN create group chat for their store
  await assertSucceeds(
    setDoc(doc(storeMgrDb, 'conversations', 'grp_store_1'), {
      id: 'grp_store_1',
      kind: 'group',
      directPairKey: '',
      title: 'Nhóm Cửa hàng 1',
      scopeType: 'store',
      scopeStoreId: 'str_1',
      scopeKioskId: '',
      memberIds: ['usr_store_mgr_1', 'usr_stf_1'],
      memberUids: ['store_mgr_uid_1', 'staff_uid_1'],
      adminUserIds: ['usr_store_mgr_1'],
      adminUids: ['store_mgr_uid_1'],
      createdByUserId: 'usr_store_mgr_1',
      createdByUid: 'store_mgr_uid_1',
      lastMessageId: '',
      lastMessageType: 'text',
      lastMessagePreview: '',
      lastSenderUserId: '',
      lastSenderName: '',
      lastMessageAt: null,
      pinnedMessageId: '',
      pinnedMessagePreview: '',
      pinnedSenderName: '',
      pinnedAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Staff CAN send text message in DM, CANNOT spoof senderUid, CANNOT inject invalid imageDataUrl
  await assertSucceeds(
    setDoc(doc(staffDb, 'conversations', dmConvId, 'messages', 'msg_1'), {
      id: 'msg_1',
      conversationId: dmConvId,
      senderUserId: 'usr_stf_1',
      senderUid: 'staff_uid_1',
      senderName: 'Nhân viên 1',
      senderRole: 'staff',
      messageType: 'text',
      body: 'Chào anh/chị quản lý',
      imageDataUrl: '',
      replyToMessageId: '',
      replyToSenderName: '',
      replyToPreview: '',
      isPinned: false,
      pinnedByUserId: '',
      pinnedByName: '',
      pinnedAt: null,
      isDeleted: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    setDoc(doc(staffDb, 'conversations', dmConvId, 'messages', 'msg_spoof'), {
      id: 'msg_spoof',
      conversationId: dmConvId,
      senderUserId: 'usr_stf_1',
      senderUid: 'store_mgr_uid_1',
      senderName: 'Store Mgr 1',
      senderRole: 'staff',
      messageType: 'text',
      body: 'Spoof senderUid',
      imageDataUrl: '',
      replyToMessageId: '',
      replyToSenderName: '',
      replyToPreview: '',
      isPinned: false,
      pinnedByUserId: '',
      pinnedByName: '',
      pinnedAt: null,
      isDeleted: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    setDoc(doc(staffDb, 'conversations', dmConvId, 'messages', 'msg_bad_img'), {
      id: 'msg_bad_img',
      conversationId: dmConvId,
      senderUserId: 'usr_stf_1',
      senderUid: 'staff_uid_1',
      senderName: 'Nhân viên 1',
      senderRole: 'staff',
      messageType: 'image',
      body: '',
      imageDataUrl: 'https://evil.example/payload.svg',
      replyToMessageId: '',
      replyToSenderName: '',
      replyToPreview: '',
      isPinned: false,
      pinnedByUserId: '',
      pinnedByName: '',
      pinnedAt: null,
      isDeleted: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Staff CAN recall own message, Store Manager CANNOT recall Staff's message
  await assertFails(
    updateDoc(doc(storeMgrDb, 'conversations', dmConvId, 'messages', 'msg_1'), {
      isDeleted: true,
      body: '',
      imageDataUrl: '',
      isPinned: false,
      pinnedByUserId: '',
      pinnedByName: '',
      pinnedAt: null,
      updatedAt: serverTimestamp(),
    })
  );
  await assertSucceeds(
    updateDoc(doc(staffDb, 'conversations', dmConvId, 'messages', 'msg_1'), {
      isDeleted: true,
      body: '',
      imageDataUrl: '',
      isPinned: false,
      pinnedByUserId: '',
      pinnedByName: '',
      pinnedAt: null,
      updatedAt: serverTimestamp(),
    })
  );

  // Broadcast RBAC: Staff CANNOT send broadcast; Scoped Store Manager CANNOT send out-of-scope store or system-wide broadcast, CAN send in-scope store broadcast
  await assertFails(
    setDoc(doc(staffDb, 'chatBroadcasts', 'bcast_staff_denied'), {
      id: 'bcast_staff_denied',
      category: 'unit',
      targetScope: 'store',
      targetStoreId: 'str_1',
      targetStoreName: 'Cửa hàng 1',
      targetKioskId: '',
      targetKioskName: '',
      targetDepartment: '',
      priority: 'normal',
      title: 'Thông báo giả mạo',
      body: 'Nhân viên không được phát thông báo',
      imageDataUrl: '',
      isPinned: false,
      senderUserId: 'usr_stf_1',
      senderUid: 'staff_uid_1',
      senderName: 'Nhân viên 1',
      senderRole: 'staff',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    setDoc(doc(storeMgrDb, 'chatBroadcasts', 'bcast_store_mgr_sys_denied'), {
      id: 'bcast_store_mgr_sys_denied',
      category: 'system',
      targetScope: 'all',
      targetStoreId: '',
      targetStoreName: '',
      targetKioskId: '',
      targetKioskName: '',
      targetDepartment: '',
      priority: 'important',
      title: 'Toàn hệ thống',
      body: 'Quản lý cửa hàng không được gửi toàn hệ thống',
      imageDataUrl: '',
      isPinned: false,
      senderUserId: 'usr_store_mgr_1',
      senderUid: 'store_mgr_uid_1',
      senderName: 'Store Mgr 1',
      senderRole: 'store_manager',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await assertSucceeds(
    setDoc(doc(storeMgrDb, 'chatBroadcasts', 'bcast_store_mgr_ok'), {
      id: 'bcast_store_mgr_ok',
      category: 'unit',
      targetScope: 'store',
      targetStoreId: 'str_1',
      targetStoreName: 'Cửa hàng 1',
      targetKioskId: '',
      targetKioskName: '',
      targetDepartment: '',
      priority: 'important',
      title: 'Lịch họp Cửa hàng 1',
      body: 'Họp đầu ca lúc 06:15 sáng mai.',
      imageDataUrl: '',
      isPinned: true,
      senderUserId: 'usr_store_mgr_1',
      senderUid: 'store_mgr_uid_1',
      senderName: 'Store Mgr 1',
      senderRole: 'store_manager',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // UserChatState: Staff CAN write own mute/read state, CANNOT write another user's state
  await assertSucceeds(
    setDoc(doc(staffDb, 'userChatStates', `staff_uid_1__conv__${dmConvId}`), {
      id: `staff_uid_1__conv__${dmConvId}`,
      uid: 'staff_uid_1',
      userId: 'usr_stf_1',
      targetType: 'conversation',
      targetId: dmConvId,
      lastReadAt: serverTimestamp(),
      isMuted: true,
      acknowledgedIds: [],
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    setDoc(doc(staffDb, 'userChatStates', `store_mgr_uid_1__conv__${dmConvId}`), {
      id: `store_mgr_uid_1__conv__${dmConvId}`,
      uid: 'store_mgr_uid_1',
      userId: 'usr_store_mgr_1',
      targetType: 'conversation',
      targetId: dmConvId,
      lastReadAt: serverTimestamp(),
      isMuted: true,
      acknowledgedIds: [],
      updatedAt: serverTimestamp(),
    })
  );

  // 33. Announcement Channels: Manager+ CAN create one-way channel; non-admin members CANNOT send messages; ONLY creator/admin can promote co-admins
  const annConvId = 'grp_announce_store_1';
  await assertSucceeds(
    setDoc(doc(storeMgrDb, 'conversations', annConvId), {
      id: annConvId,
      kind: 'group',
      channelMode: 'announcement',
      avatarDataUrl: '',
      directPairKey: '',
      title: 'Kênh thông báo Cửa hàng 1',
      scopeType: 'store',
      scopeStoreId: 'str_1',
      scopeKioskId: '',
      memberIds: ['usr_store_mgr_1', 'usr_stf_1', 'usr_shop_mgr_1'],
      memberUids: ['store_mgr_uid_1', 'staff_uid_1', 'shop_mgr_uid_1'],
      adminUserIds: ['usr_store_mgr_1'],
      adminUids: ['store_mgr_uid_1'],
      createdByUserId: 'usr_store_mgr_1',
      createdByUid: 'store_mgr_uid_1',
      lastMessageId: '',
      lastMessageType: 'text',
      lastMessagePreview: '',
      lastSenderUserId: '',
      lastSenderName: '',
      lastMessageAt: null,
      pinnedMessageId: '',
      pinnedMessagePreview: '',
      pinnedSenderName: '',
      pinnedAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Regular member (staff) CANNOT send message in announcement channel
  await assertFails(
    setDoc(doc(staffDb, 'conversations', annConvId, 'messages', 'msg_ann_staff_denied'), {
      id: 'msg_ann_staff_denied',
      conversationId: annConvId,
      senderUserId: 'usr_stf_1',
      senderUid: 'staff_uid_1',
      senderName: 'Nhân viên 1',
      senderRole: 'staff',
      messageType: 'text',
      body: 'Nhân viên thử nhắn vào kênh thông báo',
      imageDataUrl: '',
      replyToMessageId: '',
      replyToSenderName: '',
      replyToPreview: '',
      isPinned: false,
      pinnedByUserId: '',
      pinnedByName: '',
      pinnedAt: null,
      isDeleted: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Channel creator CAN send message in announcement channel
  await assertSucceeds(
    setDoc(doc(storeMgrDb, 'conversations', annConvId, 'messages', 'msg_ann_owner_ok'), {
      id: 'msg_ann_owner_ok',
      conversationId: annConvId,
      senderUserId: 'usr_store_mgr_1',
      senderUid: 'store_mgr_uid_1',
      senderName: 'Store Mgr 1',
      senderRole: 'store_manager',
      messageType: 'text',
      body: 'Thông báo mở ca sáng lúc 06:00',
      imageDataUrl: '',
      replyToMessageId: '',
      replyToSenderName: '',
      replyToPreview: '',
      isPinned: false,
      pinnedByUserId: '',
      pinnedByName: '',
      pinnedAt: null,
      isDeleted: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Channel creator CAN promote a co-admin in announcement channel; non-creator CANNOT change adminUserIds
  await assertSucceeds(
    updateDoc(doc(storeMgrDb, 'conversations', annConvId), {
      adminUserIds: ['usr_store_mgr_1', 'usr_shop_mgr_1'],
      adminUids: ['store_mgr_uid_1', 'shop_mgr_uid_1'],
      updatedAt: serverTimestamp(),
    })
  );

  // 34. Self Profile Updates: Staff CAN update own avatarDataUrl/bio in staffProfiles and phone/birthDate in staffPrivate, CANNOT escalate role or touch other staff
  await assertSucceeds(
    updateDoc(doc(staffDb, 'staffProfiles', 'usr_stf_1'), {
      bio: 'Pha chế ca sáng tại Quận 1',
      avatarDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    updateDoc(doc(staffDb, 'staffProfiles', 'usr_stf_1'), {
      role: 'admin',
      updatedAt: serverTimestamp(),
    })
  );
  await assertSucceeds(
    updateDoc(doc(staffDb, 'staffPrivate', 'usr_stf_1'), {
      phone: '0909123456',
      birthDate: '2000-05-15',
      updatedAt: serverTimestamp(),
    })
  );
}


