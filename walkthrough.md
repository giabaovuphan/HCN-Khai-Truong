# Security Summary

**Reviewed Files**: 14
**Issues Resolved**: 8

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Exposed VAPID Keys & Local DB | `.gitignore`, `server.ts`, `scripts/rotate-vapid.ts` | 900–988 | Old VAPID keys inside `data/app.db` matched an earlier committed copy and `data/` was not ignored in Git. | High | Fixed / Follow-Up (Secrets) | Removed `data/` from workspace/index, added `data/` and `*.db*` to `.gitignore`, auto-generated fresh keys locally on boot, and added `npm run vapid:rotate` so rotated keys can be pasted into AI Studio Secrets. |
| Out-of-Scope Push Dispatch | `server.ts`, `src/server/securityHardening.ts` | 1875–2025 | Scoped `store_manager` and `chain_manager` accounts could pass arbitrary staff IDs (up to 50) to `/api/push/dispatch` without store/kiosk verification. | Medium | Fixed | Added `filterScopedPushRecipients` backed by server-fetched target `staffProfiles`, `takeawayKiosks`, and `openings` to strip out-of-scope or inactive recipients and return HTTP `403` if none remain. |
| Missing Rules Test Harness | `firebase.json`, `scripts/run-firestore-rules-tests.ts`, `firestore.rules.test.ts` | 1–386 | `runDirtyDozenChecks` was unused without `firebase.json` or `@firebase/rules-unit-testing`, leaving 1,759 lines of rules unexecuted. | Medium | Fixed | Added `firebase.json`, `@firebase/rules-unit-testing`, `npm run test:rules` runner calling `runDirtyDozenChecks` + checks #23–#24 (`auditLogs` write denial & `shop_manager`), plus static invariant tests in `npm test`. |
| Missing Browser Security Headers | `server.ts`, `src/server/securityHardening.ts` | 898–915 | Server did not emit `Content-Security-Policy`, `frame-ancestors`, or `Strict-Transport-Security`. | Medium | Fixed | Added `Content-Security-Policy` allowlisting Firebase, Leaflet/OSM, Google Fonts, and PWA workers with `frame-ancestors 'self' https://aistudio.google.com ...`, plus `Strict-Transport-Security` on HTTPS/production. |
| Client-Written Audit Logs | `server.ts`, `src/hooks/useRealtimeSync.ts`, `firestore.rules` | 2026–2195, 1742–1752 | Browsers wrote `auditLogs` directly to Firestore and rules did not force audit logging on operations. | Medium | Fixed | Added `POST /api/audit/log` and `GET /api/audit/logs` deriving `actorUid`, `actorUserId`, `actorRole`, and `actorName` from verified Firebase tokens, migrated client writes, and locked `firestore.rules` on `/auditLogs` to read-only (`allow create, update, delete: if false;`). |
| Vulnerable Transitive Packages | `package.json`, `bun.lock` | 61–65 | `firebase` and `firebase-admin` pulled older `@grpc/grpc-js` (`1.9.16`) and `websocket-driver` (`0.8.0`); `xlsx` remains write-only without upstream patch. | Low | Fixed (`firebase`) / Mitigated (`xlsx`) | Added compatibility `overrides` upgrading `@grpc/grpc-js` to `^1.14.7` and `websocket-driver` to `>=0.8.3`, verified via `bun audit`; kept `xlsx` strictly write-only for report generation. |
| Unused Tooling & Screenshots | `.agents/`, `agent/`, `skills-lock.json`, `public/assets/aistudio/` | — | AI tool documentation folders and 18 old debug screenshots inflated repo size. | Low | Fixed | Removed `.agents/`, `agent/`, `skills-lock.json`, and all `Screenshot_*.jpg` files while preserving `/public/assets/aistudio/Logo_HCN_Coffee_94717708.png`. |
| Hardcoded Admin Email & Disk Read in `/api/health` | `server.ts` | 62–82, 1660–1675 | `BOOTSTRAP_ADMIN_EMAIL` fell back to a literal email in source code, and `/api/health` read `package.json` synchronously on every request. | Low | Fixed | Removed literal fallback from `BOOTSTRAP_ADMIN_EMAIL`, added empty-string safe `isBootstrapAdminEmailMatch`, and cached `SERVER_APP_VERSION` once at server startup. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Firebase Token & Access Gate | `server.ts`, `src/server/firebaseAuth.ts` | Every protected `/api/*` endpoint verifies Firebase ID Tokens against `firebaseConfig.projectId`, requires `email_verified`, and resolves active `members` role/store/kiosk claims server-side. |
| Clickjacking & Origin Policy | `server.ts`, `src/server/securityHardening.ts` | Emits strict `Content-Security-Policy` with `object-src 'none'`, `base-uri 'self'`, `frame-ancestors` restricted to `'self'` and AI Studio preview domains, plus HSTS on HTTPS/production. |
| Immutable Audit Trail | `server.ts`, `firestore.rules` | Browser writes/updates/deletes to Firestore `auditLogs` are rejected (`if false`); new audit entries are stamped and stored strictly on the server via `/api/audit/log`. |

## PoC Verification

### Out-of-Scope Push Dispatch by Scoped Manager
#### Summary
| Field | Value |
|---|---|
| Issue Type | Broken Access Control (Out-of-Scope Push Notification Dispatch) |
| Impact | Medium |
| Affected File | `server.ts`, `src/server/securityHardening.ts` |
| Test Scenario | A `store_manager` managing only `str_1` / `ksk_1` calls `POST /api/push/dispatch` with `kioskId: "ksk_1"` and `recipientStaffIds: ["stf_s1", "stf_s2", "stf_off"]` where `stf_s2` belongs to `str_2` and `stf_off` is inactive. |

#### How It Was Fixed
Added `fetchStaffDispatchProfiles` and `filterScopedPushRecipients` so the server loads target `staffProfiles` and `takeawayKiosks.storeId` directly from Firestore and filters out any inactive or out-of-scope targets before sending Web Push notifications.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/push/dispatch` authenticates the caller via `requireFirebaseAuth` and loads `req.memberAccess` (`store_manager`, `assignedStoreIds: ['str_1']`, `assignedKioskIds: ['ksk_1']`). | Authenticated caller context resolved |
| 2 | `fetchStaffDispatchProfiles` fetches `stf_s1`, `stf_s2`, and `stf_off` from Firestore, returning their `isActive`, `role`, `storeId`, `assignedStoreIds`, and `assignedKioskIds`. | Authoritative target scopes loaded |
| 3 | `filterScopedPushRecipients` checks each target against `ksk_1` and `str_1`, dropping `stf_s2` (belongs to `str_2`) and `stf_off` (`isActive: false`), or returning HTTP `403` if zero valid recipients remain. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Scoped managers can no longer dispatch Web Push alerts to staff outside their assigned stores, kiosks, or openings.

---

### Direct Browser Audit Log Tampering / Bypass
#### Summary
| Field | Value |
|---|---|
| Issue Type | Client-Side Audit Forgery & Missing Server Identity Binding |
| Impact | Medium |
| Affected File | `firestore.rules`, `server.ts`, `src/hooks/useRealtimeSync.ts` |
| Test Scenario | A signed-in manager attempts `setDoc(doc(db, 'auditLogs', 'log_direct_blocked'), { actorUid: '...', ... })` directly from browser SDK, or sends spoofed `actorRole: 'admin'` to `/api/audit/log`. |

#### How It Was Fixed
Locked `/auditLogs/{logId}` in `firestore.rules` with `allow create, update, delete: if false;`, created `POST /api/audit/log` & `GET /api/audit/logs` on `server.ts` where `actorUid`, `actorUserId`, `actorRole`, `actorName`, and `createdAt` are derived solely from the verified token and member record, and updated `useRealtimeSync.ts` to call `/api/audit/log`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Direct browser `setDoc` on `/auditLogs/log_direct_blocked` hits `firestore.rules` line `allow create, update, delete: if false;`. | Direct Firestore write rejected |
| 2 | `POST /api/audit/log` authenticates the token, validates `actionType`/`targetType`/`summary` via `validateAuditLogPayload`, and overwrites actor fields with `req.firebaseClaims.uid`, `req.memberAccess.staffId`, and `req.memberAccess.role`. | Spoofed fields ignored |
| 3 | Server inserts the row into SQLite `audit_logs` with `createdAt = new Date().toISOString()`. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Browsers can neither forge audit metadata nor tamper with Firestore `auditLogs` documents directly.
