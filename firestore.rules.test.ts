/**
 * Security Rules TDD Specification (Dirty Dozen + Takeaway Verification Matrix)
 * Verifies adversarial payloads against the Eight Pillars in firestore.rules.
 */
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';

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

  // 23. Direct Client Audit Log Write Must Fail (Server-Side Only)
  await assertFails(
    setDoc(doc(mgrDb, 'auditLogs', 'log_direct_blocked'), {
      id: 'log_direct_blocked',
      actorUid: 'mgr_uid_1',
      actorUserId: 'usr_mgr_1',
      actorName: 'Mgr 1',
      actorRole: 'chain_manager',
      actionType: 'user_update',
      targetType: 'user',
      targetId: 'u1',
      targetLabel: 'U1',
      summary: 'Direct browser audit write must fail',
      createdAt: serverTimestamp(),
    })
  );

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
}

