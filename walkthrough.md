# Security Summary

**Reviewed Files**: 18
**Issues Resolved**: 15 (including all technical findings from v3.8.2 audit & workspace cleanup)

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Sensitive Files & Vite Source Exposure (F1) | `server.ts`, `src/server/securityHardening.ts`, `vite.config.ts`, `package.json` | — | Requests for paths such as `/data/app.db`, `/server.ts`, `/firestore.rules`, `/src/server/*`, `/@fs/...`, and `.env*` were reachable through dev middleware, and `npm start` lacked `NODE_ENV=production`. | High | Fixed (Runtime) / Follow-Up (AI Studio Preview Sharing) | Added `isSensitiveServerPath` middleware before static/Vite handlers returning HTTP `404`, hardened `vite.config.ts` `server.fs.deny`, and updated `start` to `NODE_ENV=production node server.ts`. Ensure AI Studio preview sharing settings remain restricted. |
| Ephemeral Audit Log Storage & Flooding (F2) | `server.ts`, `src/server/securityHardening.ts` | — | `/api/audit/log` stored entries only in local SQLite without structured log export, retention cleanup, or per-user daily quotas. | High | Fixed | Added structured Cloud Logging JSON output to stdout (`severity: NOTICE`), 90-day / 5,000-row retention pruning, and a 400-entry daily per-user quota (`429`) on `/api/audit/log`. |
| Content-Security-Policy & Inline Script (F3) | `index.html`, `public/theme-init.js`, `vite.config.ts`, `src/server/securityHardening.ts` | — | Production `script-src` still allowed `'unsafe-inline'` for a theme bootstrap script, Esri satellite tiles were missing from `img-src`, and unused geocoder origins remained in `connect-src`. | Medium | Fixed | Moved the pre-paint theme script to `/public/theme-init.js` (precached in `VitePWA`), removed `'unsafe-inline'` from production `script-src`, added `https://server.arcgisonline.com` to `img-src` & `connect-src`, and removed unused geocoding origins. |
| Exposed VAPID Keys & Local DB (F4) | `.gitignore`, `server.ts`, `scripts/rotate-vapid.ts` | 900–988 | Old VAPID keys inside `data/app.db` matched an earlier committed copy and `data/` was not ignored in Git. | High | Fixed / Follow-Up (Secrets) | Removed `data/` from workspace/index, added `data/` and `*.db*` to `.gitignore`, auto-generated fresh keys locally on boot, and added `npm run vapid:rotate` so rotated keys can be set in AI Studio Secrets (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`). |
| Unvalidated Web Push Endpoints / SSRF (F5) | `server.ts`, `src/server/securityHardening.ts` | — | `/api/push/subscribe` only checked for `https://`, allowing a caller to register internal or arbitrary webhook URLs for server-side POST requests. | Medium | Fixed | Added `isAllowedPushEndpoint` allowing only HTTPS port 443 endpoints without credentials on official browser push hosts (`fcm.googleapis.com`, `updates.push.services.mozilla.com`, `push.services.mozilla.com`, `push.apple.com`, `notify.windows.com`), enforced on subscribe, Firestore device lookup, and dispatch. |
| Audit Target Existence & Scope Checks (F6) | `server.ts`, `src/server/securityHardening.ts` | — | Scoped managers could submit audit entries referencing target IDs outside their assigned stores, kiosks, or openings. | Medium | Fixed | Added Firestore document lookup and `canActorWriteScopedAuditTarget` in `POST /api/audit/log` to verify target existence and store/kiosk/opening ownership before writing, returning HTTP `403` on out-of-scope targets. |
| Firebase App Check & Client Key Restrictions (F7) | `src/lib/firebase.ts`, `firebase-applet-config.json`, `src/server/securityHardening.ts` | — | Client Firebase config is public in browser bundles; abuse protection relies on App Check and HTTP referrer restrictions. | Medium | Fixed (Client App Check SDK) / Follow-Up (Console Monitor & Key Referrers) | Integrated `initializeAppCheck` with `ReCaptchaEnterpriseProvider` (`isTokenAutoRefreshEnabled: true`) using the configured site key and added `https://www.google.com/recaptcha/` to `script-src`/`connect-src`. Keep App Check in Monitor mode before enforcing if other apps share the Firebase project, and restrict browser API key HTTP referrers in Google Cloud Console. |
| Out-of-Scope Push Dispatch | `server.ts`, `src/server/securityHardening.ts` | 1875–2025 | Scoped `store_manager` and `chain_manager` accounts could pass arbitrary staff IDs (up to 50) to `/api/push/dispatch` without store/kiosk verification. | Medium | Fixed | Added `filterScopedPushRecipients` backed by server-fetched target `staffProfiles`, `takeawayKiosks`, and `openings` to strip out-of-scope or inactive recipients and return HTTP `403` if none remain. |
| Firestore Rules Emulator Harness (F8) | `firebase.json`, `package.json`, `scripts/run-firestore-rules-tests.ts`, `firestore.rules.test.ts` | 1–386 | `runDirtyDozenChecks` was unused and `test:rules` lacked a clean pinned emulator invocation. | Medium | Fixed / Follow-Up (Local Java 11+) | Added `firebase.json`, `@firebase/rules-unit-testing`, and updated `npm run test:rules` to `npx --yes firebase-tools@15 emulators:exec --only firestore "tsx scripts/run-firestore-rules-tests.ts"`; container lacks Java 11+, so live emulator execution should be run in CI or locally with Java 11+. |
| Client-Written Audit Logs | `server.ts`, `src/hooks/useRealtimeSync.ts`, `firestore.rules` | 2026–2195, 1742–1752 | Browsers wrote `auditLogs` directly to Firestore and rules did not force audit logging on operations. | Medium | Fixed | Added `POST /api/audit/log` and `GET /api/audit/logs` deriving `actorUid`, `actorUserId`, `actorRole`, and `actorName` from verified Firebase tokens, migrated client writes, and locked `firestore.rules` on `/auditLogs` to read-only (`allow create, update, delete: if false;`). |
| Vulnerable `xlsx`, Legacy Export & Unused Packages (F9) | `package.json`, `src/utils/exportReports.ts`, `server.ts`, `src/hooks/useRealtimeSync.ts` | — | `xlsx` had unresolved high-severity advisories, `/api/legacy-export` kept dead SQLite export routes, and unused packages/attachments remained in the repo. | Low | Fixed | Replaced `xlsx` with `exceljs`, removed `/api/legacy-export` and `readLegacySqliteSnapshot`, uninstalled unused packages (`xlsx`, `@google/genai`, `@vis.gl/react-google-maps`, `ws`, `@types/ws`), deleted duplicate root `favicon.ico` and stale attachments while keeping `Logo_HCN_Coffee_94717708.png`. |
| Vulnerable Transitive Packages | `package.json`, `bun.lock` | 61–65 | `firebase` and `firebase-admin` pulled older `@grpc/grpc-js` (`1.9.16`) and `websocket-driver` (`0.8.0`). | Low | Fixed | Added compatibility `overrides` upgrading `@grpc/grpc-js` to `^1.14.7` and `websocket-driver` to `>=0.8.3`, verified via `bun audit`. |
| Unused Tooling & Screenshots | `.agents/`, `agent/`, `skills-lock.json`, `public/assets/aistudio/` | — | AI tool documentation folders and 18 old debug screenshots inflated repo size. | Low | Fixed | Removed `.agents/`, `agent/`, `skills-lock.json`, and all `Screenshot_*.jpg` files while preserving `/public/assets/aistudio/Logo_HCN_Coffee_94717708.png`. |
| Hardcoded Admin Email & Disk Read in `/api/health` | `server.ts` | 62–82, 1660–1675 | `BOOTSTRAP_ADMIN_EMAIL` fell back to a literal email in source code, and `/api/health` read `package.json` synchronously on every request. | Low | Fixed | Removed literal fallback from `BOOTSTRAP_ADMIN_EMAIL`, added empty-string safe `isBootstrapAdminEmailMatch`, and cached `SERVER_APP_VERSION` once at server startup. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Firebase Token & Access Gate | `server.ts`, `src/server/firebaseAuth.ts` | Every protected `/api/*` endpoint verifies Firebase ID Tokens against `firebaseConfig.projectId`, requires `email_verified`, and resolves active `members` role/store/kiosk claims server-side. |
| Sensitive Path & Source Guard | `server.ts`, `src/server/securityHardening.ts`, `vite.config.ts` | Blocks server source, database files, `.env*`, Firestore rules, scripts, tests, and `/@fs/...` bypass attempts with HTTP `404` before static or Vite middleware runs. |
| Clickjacking, Strict CSP & Origin Policy | `server.ts`, `src/server/securityHardening.ts`, `public/theme-init.js` | Production `Content-Security-Policy` omits `'unsafe-inline'` in `script-src`, locks `object-src 'none'`, `base-uri 'self'`, `frame-ancestors` to `'self'` and AI Studio preview domains, allowlists Esri satellite tiles, and emits HSTS in production/HTTPS. |
| Push Endpoint SSRF Defense | `server.ts`, `src/server/securityHardening.ts` | Enforces HTTPS port-443 push endpoints restricted to official browser Web Push services at subscribe time, Firestore query time, and send time. |
| Immutable & Quota-Bounded Audit Trail | `server.ts`, `firestore.rules`, `src/server/securityHardening.ts` | Browser writes/updates/deletes to Firestore `auditLogs` are rejected (`if false`); server `/api/audit/log` verifies target scope in Firestore, enforces 400 logs/day/user, prunes SQLite retention, and streams structured JSON logs to stdout. |

## PoC Verification

### Sensitive Server Files & Source Path Exposure (F1)
#### Summary
| Field | Value |
|---|---|
| Issue Type | Sensitive File & Server Source Exposure |
| Impact | High |
| Affected File | `server.ts`, `src/server/securityHardening.ts`, `vite.config.ts` |
| Test Scenario | HTTP client requests `/data/app.db`, `/server.ts`, `/firestore.rules`, `/src/server/securityHardening.ts`, `/@fs/app/applet/server.ts`, and `/.env.example` against the running server on port 3000. |

#### How It Was Fixed
Added `isSensitiveServerPath` middleware in `server.ts` ahead of static and Vite middlewares returning HTTP `404`, and mirrored sensitive paths in `vite.config.ts` `server.fs.deny`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Incoming request URL is decoded and normalized (`decodeURIComponent`, collapsed slashes, lowercased) inside `isSensitiveServerPath`. | Encoded & `/@fs/` bypasses normalized |
| 2 | Middleware matches blocked prefixes (`/data/`, `/src/server/`, `/scripts/`, `/tests/`) and server/config files (`server.ts`, `firestore.rules`, `.env*`, `*.db*`). | Matched as sensitive |
| 3 | Express immediately returns `404 Not Found` without falling through to Vite or SPA fallback; legitimate public assets like `/theme-init.js` continue to return `200`. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Live requests to `/data/app.db`, `/server.ts`, `/firestore.rules`, `/.env.example`, and `/@fs/app/applet/server.ts` all returned HTTP `404`.

---

### Web Push Endpoint Allowlist / SSRF Protection (F5)
#### Summary
| Field | Value |
|---|---|
| Issue Type | Server-Side Request Forgery in Web Push Subscriptions |
| Impact | Medium |
| Affected File | `server.ts`, `src/server/securityHardening.ts` |
| Test Scenario | Authenticated client submits `POST /api/push/subscribe` with `endpoint: "https://169.254.169.254/latest/meta-data"` or `https://evil.example:8443/hook`. |

#### How It Was Fixed
Implemented `isAllowedPushEndpoint` restricting Web Push endpoints to HTTPS without embedded credentials on port 443 (default) and matching official browser push hostnames (`fcm.googleapis.com`, `*.push.services.mozilla.com`, `*.push.apple.com`, `*.notify.windows.com`), enforced at subscription write, Firestore device load, and dispatch send.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/push/subscribe` parses `subscription.endpoint` through `isAllowedPushEndpoint`. | Host and port inspected |
| 2 | Non-allowlisted hostnames (`169.254.169.254`, `evil.example`) or non-standard ports (`:8443`) fail validation. | Rejected with HTTP `400` |
| 3 | During `sendPushToSubscriptions`, each stored row is re-checked and any invalid legacy URL is pruned without issuing an outbound `webpush.sendNotification` request. | **Handled Safely** |

#### Conclusion
**Fix Verified** - The server rejects untrusted push webhook URLs and never performs outbound push requests to non-allowlisted hosts.

---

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

### Direct Browser Audit Log Tampering, Spoofed Targets & Flooding (F2, F6)
#### Summary
| Field | Value |
|---|---|
| Issue Type | Audit Forgery, Cross-Store Audit Injection & Log Flooding |
| Impact | High |
| Affected File | `firestore.rules`, `server.ts`, `src/server/securityHardening.ts`, `src/hooks/useRealtimeSync.ts` |
| Test Scenario | A signed-in `store_manager` attempts direct `setDoc` on `/auditLogs`, posts a fabricated `store` audit referencing an unassigned `storeId` to `/api/audit/log`, or floods more than 400 audit writes in 24h. |

#### How It Was Fixed
Locked `/auditLogs/{logId}` in `firestore.rules` (`allow create, update, delete: if false;`), added `fetchFirestoreDocForAudit` + `canActorWriteScopedAuditTarget` in `POST /api/audit/log`, enforced a 400-entry/day per-user quota (`429`), pruned SQLite audit logs by 90 days / 5,000 rows, and emitted structured JSON logs to stdout for Cloud Logging durability.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Direct browser `setDoc` on `/auditLogs/log_direct_blocked` hits `firestore.rules` line `allow create, update, delete: if false;`. | Direct Firestore write rejected |
| 2 | `POST /api/audit/log` verifies caller identity, enforces daily per-user quota (`count >= 400` -> HTTP `429`), fetches the target document in Firestore, and runs `canActorWriteScopedAuditTarget`. | Out-of-scope target rejected with HTTP `403` |
| 3 | Authorized entries overwrite `actorUid`/`actorUserId`/`actorRole`/`actorName` from verified claims, insert into bounded SQLite, and emit structured Cloud Logging JSON to stdout. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Browsers cannot forge actor metadata, log against unassigned store/kiosk/opening targets, or flood unbounded SQLite storage.

