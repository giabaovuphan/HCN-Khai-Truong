import fs from 'node:fs';
import path from 'node:path';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { runDirtyDozenChecks } from '../firestore.rules.test.ts';
import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };

async function seedFixtures(
  withSecurityRulesDisabled: (fn: (context: { firestore: () => any }) => Promise<void>) => Promise<void>
) {
  await withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const now = new Date();

    await setDoc(doc(db, 'admins', 'admin_uid_1'), {
      uid: 'admin_uid_1',
      createdBy: 'admin_uid_1',
      createdAt: now,
    });

    await setDoc(doc(db, 'members', 'mgr_uid_1'), {
      uid: 'mgr_uid_1',
      staffId: 'usr_mgr_1',
      role: 'chain_manager',
      isActive: true,
      canScheduleOpenings: true,
      assignedStoreIds: ['str_1'],
      assignedKioskIds: [],
      allowedWorkspaces: ['opening', 'takeaway'],
      defaultWorkspace: 'opening',
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'members', 'owner_uid_1'), {
      uid: 'owner_uid_1',
      staffId: 'usr_owner_1',
      role: 'owner',
      isActive: true,
      canScheduleOpenings: true,
      assignedStoreIds: [],
      assignedKioskIds: [],
      allowedWorkspaces: ['opening', 'takeaway'],
      defaultWorkspace: 'opening',
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'members', 'chain_mgr_uid_1'), {
      uid: 'chain_mgr_uid_1',
      staffId: 'usr_chain_mgr_1',
      role: 'chain_manager',
      isActive: true,
      canScheduleOpenings: true,
      assignedStoreIds: ['str_1'],
      assignedKioskIds: [],
      allowedWorkspaces: ['opening', 'takeaway'],
      defaultWorkspace: 'takeaway',
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'members', 'store_mgr_uid_1'), {
      uid: 'store_mgr_uid_1',
      staffId: 'usr_store_mgr_1',
      role: 'store_manager',
      isActive: true,
      canScheduleOpenings: false,
      assignedStoreIds: ['str_1'],
      assignedKioskIds: ['ksk_1'],
      allowedWorkspaces: ['opening', 'takeaway'],
      defaultWorkspace: 'takeaway',
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'members', 'shop_mgr_uid_1'), {
      uid: 'shop_mgr_uid_1',
      staffId: 'usr_shop_mgr_1',
      role: 'shop_manager',
      isActive: true,
      canScheduleOpenings: false,
      assignedStoreIds: ['str_1'],
      assignedKioskIds: [],
      allowedWorkspaces: ['takeaway'],
      defaultWorkspace: 'takeaway',
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'members', 'staff_uid_1'), {
      uid: 'staff_uid_1',
      staffId: 'usr_stf_1',
      role: 'staff',
      isActive: true,
      canScheduleOpenings: false,
      assignedStoreIds: ['str_1'],
      assignedKioskIds: [],
      allowedWorkspaces: ['opening', 'takeaway'],
      defaultWorkspace: 'opening',
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'stores', 'str_1'), {
      id: 'str_1',
      code: 'CH01',
      name: 'Cửa hàng 1',
      unitType: 'store',
      address: '10 Nguyễn Huệ',
      notes: '',
      isActive: true,
      createdBy: 'usr_admin_1',
      createdByUid: 'admin_uid_1',
      teamUids: ['admin_uid_1', 'mgr_uid_1', 'store_mgr_uid_1', 'staff_uid_1'],
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'takeawayKiosks', 'ksk_1'), {
      id: 'ksk_1',
      storeId: 'str_1',
      code: 'Q01',
      name: 'Quầy 1',
      address: '10 Nguyễn Huệ',
      lat: 10.77,
      lng: 106.7,
      mapsUrl: '',
      radiusMeters: 150,
      checkInNotice: '',
      shiftTemplates: [],
      isActive: true,
      createdBy: 'usr_admin_1',
      createdByUid: 'admin_uid_1',
      managerUids: ['admin_uid_1', 'store_mgr_uid_1'],
      viewerUids: ['admin_uid_1', 'store_mgr_uid_1', 'staff_uid_1'],
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'takeawayKiosks', 'ksk_unassigned_2'), {
      id: 'ksk_unassigned_2',
      storeId: 'str_other',
      code: 'Q02',
      name: 'Quầy khác',
      address: '99 Lê Lợi',
      lat: 10.78,
      lng: 106.71,
      mapsUrl: '',
      radiusMeters: 150,
      checkInNotice: '',
      shiftTemplates: [],
      isActive: true,
      createdBy: 'usr_admin_1',
      createdByUid: 'admin_uid_1',
      managerUids: ['admin_uid_1'],
      viewerUids: ['admin_uid_1'],
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'staffProfiles', 'usr_admin_1'), {
      id: 'usr_admin_1',
      internalName: 'Admin 1',
      username: 'admin.1',
      role: 'admin',
      canScheduleOpenings: true,
      canGoOpening: true,
      allowedWorkspaces: ['opening', 'takeaway', 'config'],
      defaultWorkspace: 'opening',
      storeId: '',
      assignedStoreIds: [],
      assignedKioskIds: [],
      department: 'Văn phòng',
      isActive: true,
      linkedUid: 'admin_uid_1',
      createdByUid: 'admin_uid_1',
      teamUids: ['admin_uid_1', 'mgr_uid_1', 'staff_uid_1'],
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'staffProfiles', 'usr_multistore_staff'), {
      id: 'usr_multistore_staff',
      internalName: 'Nhân viên đa CH',
      username: 'nv.dach',
      role: 'staff',
      canScheduleOpenings: false,
      canGoOpening: true,
      allowedWorkspaces: ['opening', 'takeaway'],
      defaultWorkspace: 'takeaway',
      storeId: 'str_1',
      assignedStoreIds: ['str_1', 'str_2'],
      assignedKioskIds: [],
      department: 'Cửa hàng 1',
      isActive: true,
      linkedUid: '',
      createdByUid: 'admin_uid_1',
      teamUids: ['admin_uid_1', 'store_mgr_uid_1'],
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'staffProfiles', 'usr_owner_1'), {
      id: 'usr_owner_1',
      internalName: 'Owner 1',
      username: 'owner.1',
      role: 'owner',
      canScheduleOpenings: true,
      canGoOpening: true,
      allowedWorkspaces: ['opening', 'takeaway'],
      defaultWorkspace: 'opening',
      storeId: '',
      assignedStoreIds: [],
      assignedKioskIds: [],
      department: 'Ban điều hành',
      isActive: true,
      linkedUid: 'owner_uid_1',
      createdByUid: 'admin_uid_1',
      teamUids: ['admin_uid_1', 'owner_uid_1', 'mgr_uid_1'],
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'staffProfiles', 'usr_owner_inactive'), {
      id: 'usr_owner_inactive',
      internalName: 'Owner Tạm Ngưng',
      username: 'owner.off',
      role: 'owner',
      canScheduleOpenings: true,
      canGoOpening: true,
      allowedWorkspaces: ['opening', 'takeaway'],
      defaultWorkspace: 'opening',
      storeId: '',
      assignedStoreIds: [],
      assignedKioskIds: [],
      department: 'Ban điều hành',
      isActive: false,
      linkedUid: '',
      createdByUid: 'admin_uid_1',
      teamUids: ['admin_uid_1'],
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'staffProfiles', 'usr_stf_1'), {
      id: 'usr_stf_1',
      internalName: 'Nhân viên 1',
      username: 'nv.1',
      role: 'staff',
      canScheduleOpenings: false,
      canGoOpening: true,
      allowedWorkspaces: ['opening', 'takeaway'],
      defaultWorkspace: 'opening',
      storeId: 'str_1',
      assignedStoreIds: ['str_1'],
      assignedKioskIds: [],
      department: 'Cửa hàng 1',
      isActive: true,
      linkedUid: 'staff_uid_1',
      createdByUid: 'admin_uid_1',
      teamUids: ['admin_uid_1', 'mgr_uid_1', 'staff_uid_1'],
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'openings', 'op_winmart_td'), {
      id: 'op_winmart_td',
      customerName: 'WinMart',
      locationName: 'Thủ Đức',
      address: '1 Võ Văn Ngân',
      lat: null,
      lng: null,
      mapsUrl: '',
      startDate: '2026-11-20',
      endDate: '2026-11-20',
      notes: '',
      notesRevision: 1,
      status: 'active',
      createdBy: 'usr_mgr_1',
      createdByUid: 'mgr_uid_1',
      teamUids: ['mgr_uid_1', 'staff_uid_1'],
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'openings', 'op_cancelled_1'), {
      id: 'op_cancelled_1',
      customerName: 'Cancelled',
      locationName: 'Cancelled Loc',
      address: '2 Võ Văn Ngân',
      lat: null,
      lng: null,
      mapsUrl: '',
      startDate: '2026-11-20',
      endDate: '2026-11-20',
      notes: '',
      notesRevision: 1,
      status: 'cancelled',
      createdBy: 'usr_mgr_1',
      createdByUid: 'mgr_uid_1',
      teamUids: ['mgr_uid_1', 'staff_uid_1'],
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'assignments', 'asg_1'), {
      id: 'asg_1',
      openingId: 'op_winmart_td',
      userId: 'usr_stf_1',
      assigneeUid: 'staff_uid_1',
      workDate: '2026-11-20',
      session: 'morning',
      confirmationStatus: 'pending',
      noteConfirmedRevision: 1,
      busyNote: '',
      teamUids: ['mgr_uid_1', 'staff_uid_1'],
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'assignments', 'asg_on_cancelled_op'), {
      id: 'asg_on_cancelled_op',
      openingId: 'op_cancelled_1',
      userId: 'usr_stf_1',
      assigneeUid: 'staff_uid_1',
      workDate: '2026-11-20',
      session: 'morning',
      confirmationStatus: 'pending',
      noteConfirmedRevision: 1,
      busyNote: '',
      teamUids: ['mgr_uid_1', 'staff_uid_1'],
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'kioskFeedbacks', 'fbk_1'), {
      id: 'fbk_1',
      kioskId: 'ksk_1',
      userId: 'usr_stf_1',
      authorUid: 'staff_uid_1',
      category: 'equipment',
      message: 'Thiếu đá',
      status: 'open',
      resolutionNote: '',
      resolvedByUserId: '',
      managerUids: ['admin_uid_1', 'store_mgr_uid_1'],
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'auditLogs', 'log_seed_1'), {
      id: 'log_seed_1',
      actorUid: 'admin_uid_1',
      actorUserId: 'usr_admin_1',
      actorName: 'Admin 1',
      actorRole: 'admin',
      actionType: 'system_config',
      targetType: 'system',
      targetId: 'sys',
      targetLabel: 'System',
      summary: 'Seeded legacy audit entry',
      createdAt: now,
    });
  });
}

async function run() {
  const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  const testEnv = await initializeTestEnvironment({
    projectId: firebaseConfig.projectId || 'hcn-rules-test',
    firestore: {
      rules,
      host: '127.0.0.1',
      port: 8080,
    },
  });

  try {
    await testEnv.clearFirestore();
    await seedFixtures((fn) => testEnv.withSecurityRulesDisabled(fn));

    await runDirtyDozenChecks(testEnv);

    // Additional checks: auditLogs must deny direct client create/update/delete, while allowing admin read
    const adminDb = testEnv
      .authenticatedContext('admin_uid_1', { email: 'admin@example.com', email_verified: true })
      .firestore();
    const mgrDb = testEnv
      .authenticatedContext('mgr_uid_1', { email: 'mgr1@example.com', email_verified: true })
      .firestore();
    const shopMgrDb = testEnv
      .authenticatedContext('shop_mgr_uid_1', { email: 'shopmgr1@example.com', email_verified: true })
      .firestore();

    await assertSucceeds(getDoc(doc(adminDb, 'auditLogs', 'log_seed_1')));
    await assertFails(
      setDoc(doc(adminDb, 'auditLogs', 'log_client_blocked'), {
        id: 'log_client_blocked',
        actorUid: 'admin_uid_1',
        actorUserId: 'usr_admin_1',
        actorName: 'Admin 1',
        actorRole: 'admin',
        actionType: 'system_config',
        targetType: 'system',
        targetId: 'sys',
        targetLabel: 'System',
        summary: 'Must fail from browser',
        createdAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(adminDb, 'auditLogs', 'log_seed_1'), { summary: 'Tampered' })
    );
    await assertFails(deleteDoc(doc(adminDb, 'auditLogs', 'log_seed_1')));

    await assertFails(
      setDoc(doc(mgrDb, 'auditLogs', 'log_mgr_blocked'), {
        id: 'log_mgr_blocked',
        actorUid: 'mgr_uid_1',
        actorUserId: 'usr_mgr_1',
        actorName: 'Mgr 1',
        actorRole: 'chain_manager',
        actionType: 'user_update',
        targetType: 'user',
        targetId: 'u1',
        targetLabel: 'U1',
        summary: 'Must fail from browser',
        createdAt: serverTimestamp(),
      })
    );

    // shop_manager cannot create takeawayKiosks or auditLogs
    await assertFails(
      setDoc(doc(shopMgrDb, 'takeawayKiosks', 'ksk_shop_denied'), {
        id: 'ksk_shop_denied',
        storeId: 'str_1',
      })
    );

    // Any scheduler with canScheduleOpenings can assign an active Owner as PIC and update notes/clear PIC; non-Owner PIC fails
    const ownerDb = testEnv
      .authenticatedContext('owner_uid_1', { email: 'owner@example.com', email_verified: true })
      .firestore();
    await assertSucceeds(
      updateDoc(doc(mgrDb, 'openings', 'op_winmart_td'), {
        picUserId: 'usr_owner_1',
        picName: 'Owner 1',
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(mgrDb, 'openings', 'op_winmart_td'), {
        notes: 'Cập nhật ghi chú giữ nguyên PIC',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(ownerDb, 'openings', 'op_winmart_td'), {
        picUserId: 'usr_stf_1',
        picName: 'Nhân viên 1',
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(adminDb, 'openings', 'op_winmart_td'), {
        picUserId: '',
        picName: '',
        updatedAt: serverTimestamp(),
      })
    );

    console.log('Firestore security rules unit tests (Dirty Dozen + 6-role & auditLogs checks) passed.');
  } finally {
    await testEnv.cleanup();
  }
}

run().catch((err) => {
  console.error('Firestore rules tests failed:', err);
  process.exit(1);
});
