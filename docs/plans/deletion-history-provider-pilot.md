# Firestore deletion-history pilot

Status: deferred by Felipe November 13, 2026. The private Mac family trial does
not need this provider setup. Preserve the proposal for review against the final
public hosting design; no cloud project, credentials or pilot is authorized.

Originally proposed November 12, 2026. This is gate B of the approved
[durable deletion-history plan](durable-deletion-history.md). Source and disposable tests are complete;
no Firebase project or service credential has been created.

## Concrete resources for review

- Owner: the existing owner Google account, verified during setup.
- New dedicated project: Meal Planner Recovery; proposed ID
  meal-planner-recovery-fh-2026 (availability unverified). Do not reuse an existing
  unrelated project. If the ID is unavailable, record/review the replacement ID.
- Plan: Spark, with no linked billing account, payment method or trial credits.
- One default Standard Firestore database, regional us-west2 (Los Angeles).
  Verify location/edition and free quota before creation.
- No Analytics, Firebase Authentication, Storage bucket, Hosting, Functions,
  Cloud Run, PITR, paid TTL, backups, clone or restore feature.
- Rules deny all mobile/web reads/writes. Backend access uses reviewed IAM only.

## Credentials and exact access

Create deletion-history-writer with a custom project role containing:
datastore.databases.get, datastore.entities.get, datastore.entities.list,
datastore.entities.create and datastore.entities.update.

Create deletion-history-reader with only datastore.databases.get,
datastore.entities.get and datastore.entities.list. No owner/editor, IAM,
record deletion or backup/restore permissions for either service account.
Preserve normal Google-managed service agents; inspect effective policies before
issuing credentials. Do not compensate for an error by granting broad roles.

Issue one key per test identity only after policy verification. Save directly
into a new owner-private history-pilot folder under the protected recovery roots
on Windows/Mac; verify 0700/0600 or owner/SYSTEM ACLs and compare copied bytes
without displaying contents. Use the verified SSH connection for copying.
No key in chat, git, .env, browser assets, Drive sync or the family API environment.
Revoke/delete issued test keys after acceptance unless explicitly retained for
the later approved operational rollout.

## Data and scope

Only authority pilot-20261112 with a fresh random writer epoch and scope
disposable-deletion-history-pilot. Use a new disposable PostgreSQL cluster/database,
synthetic actors/example.test data, mocked identity-provider deletion and fresh
synthetic native age/HMAC keys. Real Clerk/family accounts and family keys/data
are not test targets.

The new Firestore authority stores encrypted synthetic records and signed
checkpoints only. Full database backups stay in their existing location.
The family API, schema, phones, backup job, Drive folder and current credentials
are not changed by this pilot.

## Checks before calling it accepted

1. Verify owner, project ID, Spark/no-billing status, region, deny-client rules and
   exact service-account permissions; record sanitized metadata privately.
2. Prove actual transaction/create/readback semantics and inspect remote documents
   for ciphertext-only content. A mock result is insufficient.
3. Exercise prepare acknowledgement, local commit, accepted/completed publication,
   same-ID retries, concurrent requests and injected lost acknowledgements.
4. Verify permission denial, credential rotation/revocation and quota/error paths
   fail closed. Do not deliberately exhaust free quotas to test those failures.
5. Lose the disposable source, retrieve current real-provider history, decrypt on
   Windows with its independent synthetic key copy, and restore/replay in a new
   isolated Mac database. Verify all removal/handoff/successor outcomes.
6. Open markers, missing records, wrong scope/epoch/key and changed checkpoints
   must stop readiness. Keep the recovery fence until reviewed reconciliation.
7. Check user-facing retry/pending messages against a disposable account flow.
   Physical phone acceptance remains separately reported if not performed.

Use bounded request counts and backoff. If storage/auth/quota/setup is unavailable,
pause the pilot. Do not enable billing or accept a charge to continue.

## Cleanup and approval boundary

Approval authorizes only the listed free resources/IAM/key issuance, synthetic
pilot writes and removal of those exact synthetic pilot documents/temporary keys
after review. Owner-only cleanup must identify the pilot authority and its exact
record IDs before deletion; runtime writer/reader keep no deletion permission.
Keep sanitized acceptance evidence and the private project empty for possible
later use. Do not delete the whole project, other documents, old backups or trash.

Family API/migration/scheduler activation, real deletion-record publication,
retention apply and paid services remain outside this approval. Prepare their
concrete backed-up rollout after provider acceptance and outstanding release gates.

References checked November 12:
- https://firebase.google.com/docs/projects/billing/firebase-pricing-plans
- https://firebase.google.com/docs/firestore/pricing
- https://firebase.google.com/docs/firestore/locations
- https://docs.cloud.google.com/firestore/native/docs/security/iam
