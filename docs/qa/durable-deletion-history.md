# Durable deletion-history implementation and disposable validation

November 12, 2026. [Approved plan](../plans/durable-deletion-history.md).
Implementation: 8957d26 on codex/durable-deletion-history.
This completes source/disposable-test gate A. Real Firestore acceptance and family
deployment are separate, unapproved operational gates.

## Delivered behavior

- Deletion requires a pinned independent authority, matching PostgreSQL identity
  and a successful encrypted PREPARED commit/readback before erasure. Unconfigured
  storage and missing publication schema fail closed with a retry response.
- The new deletion_history migration adds separate local publication bookkeeping.
  After app erasure, accepted publication precedes provider cleanup; completed is
  exposed only after final remote confirmation. Publication/provider retries and
  backoff remain distinct; no age-only receipt purge.
- Ambiguous acknowledgements reconcile the same request ID. A prepared marker
  survives SQL rollback or process loss and blocks recovery. It is never cleared
  because an older DB lacks the row. Health reports unresolved count/age/fence.
- Firestore adapter uses explicit project-bound service credentials, fixed TLS
  endpoint, public SDK transaction APIs, no implicit RPC retry and bounded
  transaction/RPC deadlines. No ADC/emulator or local-only production fallback.
  Store callbacks contain cloud operations only.
- Native age encryption and HMAC bind original source/epoch/intent, payload hashes
  and exact record sets. Completed current payloads exclude raw provider subjects.
- Fenced recovery verifies a complete current authority, exports matching signed
  journal/checkpoint, runs network-none restore/migrate/replay and rechecks the
  unchanged fence/head. It never activates the service.
  Bare offline restore now reports authoritative_history_verified:false and
  ready_for_operator_review:false rather than implying latest history was proved.
- Mobile/web pending copy covers overall deletion rather than only sign-in
  cleanup. The existing standalone/stack layouts and receipt/choice retention
  remain intact. No new page/layout, native capability or mobile dependency.

Runtime/operator setup and unresolved-state procedures are in
services/api/ops/DELETION_HISTORY.md; config and pinned Linux installer are alongside.

## Validation evidence

| Check | Final result |
| --- | --- |
| Full API suite in a new disposable PostgreSQL 17 DB | **423 passed, zero failures/errors/skips**, 9.74s |
| Separate Docker source-loss/recovery scenarios | **11 passed, zero failures/errors/skips**, 122.51s |
| Focused native drill retaining cross-machine evidence | **1 passed**, 13.47s |
| Mobile account-deletion tests | **11 passed**, 3 suites |
| Website tests and production build | **35 passed**; build succeeds |
| Initial Windows recovery/unit run | **92 passed, 18 platform/link skips** |
| API-wide Ruff, targeted formatting, whitespace | Pass |

The 423-case full API run excludes test_recovery_postgres.py because those 11
host-controlled Docker cases run separately. No Docker socket is mounted inside
the API test worker. All DB containers/volumes are newly owned/network-none;
worker communication shares only their loopback namespace, with no published
ports or family data mounts.

The final full API run covers the compatibility guard and permission/quota/lost-
commit transport regressions added after the initial Windows run. The Windows
result is historical for those additions; their current source passes in the
Linux full suite. The 11 recovery run predates only the status-schema compatibility
guard, which the latest full API suite covers; the recovery logic is unchanged.
A later test-only artifact-writing addition was exercised by the focused drill.
Do not describe every later test edit as a repeated full host/Docker suite.

Actual runtimes: Linux API Python 3.13 and private Mac operator Python 3.14.
Official google-cloud-firestore 2.34.1/google-auth 2.62.2 resolve with 14 additional
locked packages; existing dependency versions are unchanged. Linux ARM64 and the
Mac/Windows native age 1.3.2 paths execute successfully. The AMD64 archive is pinned
but a Linux AMD64 image was not built in this run.

## Cross-machine recovery drill

1. Take a populated widget_devices dump in a disposable cluster; migrate only
   that synthetic source to deletion_history.
2. Run actual erasure/ownership/handoff logic with a mocked identity provider.
   The API encrypts records with the native Linux age binary; a fake transactional
   authority retains the encrypted records and signed checkpoint.
3. Destroy the original source container/volume. Recover via current fenced
   history and independent synthetic key copies; verify erasure and original
   handoff/successor decisions in a new isolated database.
4. Transfer only fictional encrypted transport data and synthetic key copies to
   an owner/SYSTEM-restricted Windows directory over verified SSH.
5. Native Windows age decrypts Linux-produced records; the Windows HMAC copy
   authenticates all 3 records and exports a signed journal/checkpoint.
6. Transfer those Windows-verified artifacts back into separate private Mac roots
   and restore/replay again. Result: 3 reapplied, provider_calls:0, activated:false,
   disposable_target_removed:true.

The real Google endpoint, credential refresh/revocation, effective IAM and quota
behavior are not proved by the fake transport. This is cryptographic/state-machine/
PostgreSQL acceptance, not live-cloud acceptance or a claim of actual off-Mac
Firestore durability. The operator-readiness path is tested against the fake
authority; a bare Windows-export replay remains offline-only.

## Failures found and corrected

- The first isolated image lacked pytest in its selected interpreter. Installing
  the already locked dev requirements into the explicit test venv fixed this;
  no family runtime or shared system environment was altered.
- The clean full-suite bundle omitted the existing public Unicode emoji fixture.
  Adding that exact tracked fixture fixed the unrelated validation failure.
- Two existing recipe/meal-plan assertions still expected account_deletion head;
  update to the approved deletion_history revision.
- Review found missing-publication-schema status could produce a DB error or
  misleading completion. A clear 503 guard and regression now pass.
- The extra Windows-key rehearsal initially supplied journal/checkpoint in one
  parent; the existing safety guard refused before restoring anything. Separate
  roots passed.

## Preserved boundaries and remaining gates

Family HTTPS health remains ok, revision widget_devices and the original accepted
backup-job release remains loaded. No family migration, API/job/image replacement,
phone installation, real provider deletion, cloud resource/credential issuance,
Drive change, backup expiry or paid resource occurred.

Source/log/JUnit/cross-machine receipts are retained privately on the Mac/Windows;
new synthetic test data/keys and decrypted rehearsal copies are removed after
verification. No pre-existing backup or protected family key is removed.

Orphan markers and lost fence receipts intentionally need operator review; no
automatic abort/release exists. A broader reconciliation/cutover tool must be
reviewed before introducing it. Record-count/size bounds fail closed rather than
expire history. Normal owner/admin control-plane actions remain trusted; this is
not protection against a malicious owner rolling back the authoritative service.

Next: the [provider pilot](../plans/deletion-history-provider-pilot.md) describes the exact proposed
no-billing project, IAM identities, synthetic namespace and acceptance checks.
After actual provider acceptance, finish historical receipt bootstrap, independent
offline-key custody, journal-aware daily backup verification, legacy/cloud
retention and log policy, then review a fresh-backed-up family rollout. The
current pre-deletion daily job must not merely have its revision pin advanced.
