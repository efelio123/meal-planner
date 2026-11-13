# Durable off-Mac deletion history

November 13 scope update: source/test work is complete, but Felipe defers real
provider setup and further family production-hardening rollout. The Mac is a
private family trial. Retain the code/evidence and existing working backups;
reassess operational design when public hosting is selected. Do not treat the
remaining gates below as prerequisites for continued family testing.

Status: approved by Felipe November 12, 2026 ("approved"). Planning branch
codex/deletion-history-plan, from clean
retention evidence commit c22b1c0. Felipe confirms that recovery storage must be
reachable before deletion begins; outages should produce a retry message.
Implementation branch codex/durable-deletion-history, from approved plan 0bf0f16.
This approval covers source/dependencies/disposable tests. Concrete provider setup
and family rollout retain the separate review gates below.

Gate A delivered at 8957d26: 423 disposable API tests, 11 separate PostgreSQL
recovery scenarios, 11 mobile tests and 35 website tests/build pass. Windows authenticates Linux-encrypted synthetic
records with independent key copies; those artifacts restore/replay on the Mac.
See [validation evidence](../qa/durable-deletion-history.md). Gate B remains
unapproved/unverified; see the [concrete provider proposal](deletion-history-provider-pilot.md).

## Goal and current boundary

Ensure restoring an old app backup cannot silently revive deleted users or removed
contributions. Preserve encrypted replay instructions independently of the Mac,
detect interrupted/unpublished work, and require complete current history before
an operator can approve recovery. Keep the total cloud cost at $0.

Existing replay already checks signed journals, source/scope, successor/handoff
decisions and offline isolation. Family production remains widget_devices.
The account-deletion feature, retry worker, retention controls and new catalogue
writer have not been deployed there. No family account is a test subject.

## Proposed store and cost

Use a separate owner-controlled Firebase project on the no-billing Spark plan,
with one default Standard Firestore database for encrypted recovery records and
an authoritative completeness checkpoint. Keep full database snapshots in their
existing private Drive child. No mobile Firebase SDK or Firebase Authentication.

Why: Firestore supports atomic, serializable transactions for records/checkpoints.
Drive Desktop provides asynchronous file sync; our current Drive connector also
cannot reliably enumerate scoped binary trash. A direct Drive API publisher would
add unattended OAuth setup and still require proving suitable authoritative
checkpoint/concurrency semantics. A second Windows/Mac copy depends on another
home machine being online. Firestore makes the small independent authority
explicit; it adds a service credential, client dependencies and operational upkeep.

Current no-cost quotas include 1 GiB storage, 50,000 reads/day and 20,000 writes/day.
No billing account, payment method, free-trial billing credits or Blaze upgrade.
No Functions, Cloud Run, paid TTL, PITR, backups, restores or cloning.
Verify plan/billing status before provider setup; stop if any step requires payment.
Quota/auth failures block new deletions and retry later rather than incur charges.

## Security and dependencies

- Server/operator access only. Deny all mobile/web client access in Firestore
  rules; server clients use IAM, so rules do not replace IAM restrictions.
  Dedicated runtime service account with narrowly reviewed get/list/create/update
  and transaction permissions; no owner/editor role, record deletion or IAM powers.
  Use a separate read-only recovery identity where practical. No public endpoint.
- Encrypt signed payloads locally with the existing native age recipient and
  recovery key. Google receives ciphertext plus bounded opaque routing/version
  metadata, never plaintext household choices, names, emails or provider subjects.
  Decryption identities stay in the protected Mac/Windows recovery folders.
- Keep service credentials in separate owner-only configuration, excluded from
  repo, backups, frontend assets and logs. Prefer existing protected credential
  facilities; never ask Felipe to paste a key into chat. Reauthenticate/rotate
  only through a reviewed operator flow.
- Proposed exact direct clients: google-cloud-firestore 2.34.1 and google-auth
  2.62.2, verified from official package metadata November 12. Both declare
  Python >=3.10; validate the resolved lock on API Python3.13 and operator3.14.
  Use the official client rather than implementing token signing or transactional
  retries by hand. Add only needed runtime packages, with a reviewed lock diff;
  no Expo/Clerk upgrade or full Firebase Admin SDK.
- API runtime packaging needs a native age1.3.2 executable, rather than trying to
  execute the Mac binary inside its Linux container. Pin official archive SHA256:
  Linux AMD64 cbe24006683f8eb669266162894b9a522a1af52f2665fbc63a4bb032ed26ac10;
  Linux ARM64 6b8dc4333c53a5a57c9e5834e3a48f92605d7154014cd07269ff3327db5d37f4.
  Recheck advisories and executable versions before use. No system installation.

## Publication and deletion behavior

1. Pin cloud project/database, deployment scope, PostgreSQL identity and a writer
   epoch in private configuration. Never discover an authority by newest filename,
   local mtime or the highest-looking untrusted export. Serialize publication and
   make duplicate request IDs idempotent. Cloud transactions update a signed
   sequence/completeness checkpoint with the corresponding record state.
   Retried Firestore callbacks contain cloud operations only; never place SQL
   erasure or Clerk calls inside an automatically retried transaction callback.

2. After recent authentication, exact household impact and successor/consent
   validation, but before erasure, publish/read back a signed encrypted PREPARED
   record and an open-operation marker. It includes the original replay decisions
   and source identity. Use bounded RPC/lock timeouts. If acknowledgement cannot be
   established, do not start erasure. Ambiguous prepare writes are reconciled by
   the same request ID, not blindly retried under a different ID.

3. Commit the existing app-erasure transaction with durable local publication
   bookkeeping. Then publish the accepted replay record and close its open marker
   atomically with the remote checkpoint. A periodic export is a repair mechanism,
   not the primary protection. If the process dies between stores, the outstanding
   cloud marker proves history is unresolved and blocks automatic recovery.
   Never clear an orphan because an old backup lacks the request. Reconcile only
   using authoritative live state or explicit operator review.

4. Provider cleanup remains retryable. Account status is completed only after
   required local, provider and remote-publication work is confirmed. Track provider
   cleanup and publication separately; replay cannot regress a completed receipt
   to pending. Existing pending cloud records protect app erasure while final
   provider status is being reconciled. Do not expose publisher internals to users.

5. Mobile and website retain choices on pre-erasure failure and show a clear retry
   action. Post-acceptance/ambiguous failures show pending or unable-to-confirm
   status, preserving the existing receipt across sign-out. Never say no deletion
   occurred once erasure may have committed. Update the current pending message,
   which mentions only sign-in cleanup, to cover actual outstanding work.

6. Background repair on startup/every five minutes uses bounded retries and
   backoff, with no new email/message channel. Only changed records publish;
   no continual full-history uploads. Private status shows oldest unresolved work,
   source/epoch, last confirmed sequence and auth/quota failures, without PII.
   Prepare templates locally; no family scheduler changes in this implementation.

## Recovery and retention

Fetch the authoritative checkpoint and complete record set from the pinned live
store in one consistent read view; verify source, scope, signatures, sequence,
count/digest and every referenced ciphertext hash before producing a replay journal.
Any open operation, missing record, unknown epoch, inconsistent pagination, corrupt
payload or unavailable authority blocks readiness. An old matching offline export
is not a substitute for establishing the latest authority.

Reuse the existing network-none PostgreSQL restore/migrate/replay worker. Retrieve
cloud data outside the offline container, then pass only verified private artifacts.
No provider/cloud credentials or network enter replay. Fence new deletion acceptance
while taking the final recovery view and reviewing cutover, and recheck authority
before activation. The tool still returns activated:false; no live DB switch.

Guarantee sought: an acknowledged completed deletion has independently confirmed
replay history; an interrupted operation cannot pass recovery silently. No fixed
periodic-loss window, blanket zero-loss claim or automatic recovery from uncertain
operations. Refusal/manual review is an intentional availability tradeoff.

Target 90 days for minimal completed deletion records; unresolved/pending work and
records required by retained snapshots need explicit exceptions. Do not implement
automatic expiry in this slice. Current cloud records should replace obsolete
pending payloads after confirmed completion, removing raw provider subjects from
the current completed record; do not retain immutable copies of those payloads as
an audit trail. Existing backup/archive history still has its separate retention
policy. No lifetime/privacy promise until all copies are accounted for.

## Affected areas and delivery gates

Affected: account_deletion service/status/retry, a new local publication-bookkeeping
migration, recovery adapters/journal/checkpoint validation, operational packaging/
configuration, focused mobile and website pending/error copy/tests, ops runbooks
and roadmap. Preserve original owner/content decisions and existing widget cleanup.

A. After plan approval, implement source, migration, templates and tests using
fictional records, a fake transport and disposable PostgreSQL only. No family
migration, deletion, new live job or cleanup of existing backups.

B. Prepare a concrete provider pilot: exact owner/project/region, Spark/no-billing
evidence, IAM policy, credential handling, quotas and synthetic namespace. Present
it before creating cloud resources or issuing credentials. Then, after that
approval, prove real transactions/readback, credential refresh/revocation,
encrypted recovery and failure behavior using only fictional accounts/records.
A mocked adapter is not acceptance of the actual provider.

C. After pilot acceptance and the outstanding retention/key/log gates, propose a
separate backed-up family API/schema/job rollout. Do not enable deletion merely
because its migration exists. Retention apply remains separately unapproved.

## Validation

Complete intended edits before one coordinated validation pass. Run targeted state
machine tests and the full disposable PostgreSQL API suite for this schema change.
Exercise crashes/timeouts at prepare, SQL commit, remote acceptance and completion;
ambiguous RPC results, duplicate/concurrent requests, changed household data,
credentials/quota failures, pending-provider reconciliation and bounded retries.

Recovery drills start with an old populated dump, erase fictional accounts using
both removal/handoff and ownership choices, then lose the original source and
recover using only the cloud test authority and the independent Windows key copy.
Test open markers, stale/rolled-back offline exports, missing/truncated ciphertext,
wrong scope/epoch/key, checkpoint conflicts and repeated replay. Failure must
prevent readiness. No family account or real provider identity is deleted.

Validate changed mobile/web messages, route/session cleanup and SDK compatibility.
Real-cloud smoke and physical phone acceptance are reported separately from mocks
and tests. No success claim for the provider or family rollout before those gates.

## Review decisions

Confirmed by Felipe: require recovery storage before erasure; show retry on outage.
Approved and implemented: the Firestore-based design, dependency/binary scope and
source/test work above. Provider resources/IAM and family deployment still require
their own concrete reviews. If Firestore cannot operate within the no-billing constraints,
return with alternatives before implementing a different provider.

## Official references checked November 12, 2026

- https://firebase.google.com/docs/projects/billing/firebase-pricing-plans
- https://firebase.google.com/docs/firestore/pricing
- https://firebase.google.com/docs/firestore/manage-data/transactions
- https://firebase.google.com/docs/firestore/transaction-data-contention
- https://docs.cloud.google.com/firestore/native/docs/security/iam
- https://pypi.org/project/google-cloud-firestore/2.34.1/
- https://pypi.org/project/google-auth/2.62.2/
- https://github.com/FiloSottile/age/releases/tag/v1.3.2
- https://developers.google.com/workspace/drive/api/guides/api-specific-auth
- https://developers.google.com/identity/protocols/oauth2#expiration
