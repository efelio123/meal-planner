# Mac family backup rollout

Status: completed November 11, 2026 after Felipe's explicit approval ("Approved").
Implementation: `bd18a71` on `codex/mac-backup-rollout`, from approved plan commit
`f016344`. Planning began on `codex/mac-backup-rollout-plan`, from `46eea4b`.
All live gates below passed in order: signed real snapshot, isolated restore,
encrypted Drive upload/read-back, Windows-key decrypt/authentication, recovered
archive restore, and family backup-job activation. See
`../qa/mac-backup-rollout.md` for evidence and remaining release gates.
Old backup deletion and broader API/provider/app rollout remain excluded.

## Goal and boundary

Put the tested backup tools into daily family use, prove a real protected restore,
and establish an encrypted off-Mac recovery copy at $0. Keep the current family
API, database schema/data, phones and separate home-server dashboard running.
No account-deletion rollout, provider changes, live DB restore, existing-backup
expiry or cloud sharing change is included. This chat implements approved work.

## Verified starting point

- Family schema is `widget_devices`; existing daily backup job runs at03:15 and
  still uses the original helper. Database and API are healthy.
- Local tooling implementation is `e571316`, documented at `46eea4b`: 46 targeted
  checks including nine real PostgreSQL scenarios; earlier full API337 passes.
- Mac already has Python3.14 and Docker/cached PostgreSQL17/API-runtime images.
  Use the existing tested absolute Python path; no runtime upgrade is needed.
- Google Drive Desktop is running. Audit identified an existing private synced
  legacy-backup folder and matching remote metadata. The new family copies must
  use a dedicated child folder; do not change the legacy job or sharing.
- age, gpg and rclone are absent. OpenSSL is present. No encryption/transfer tool
  has been installed, key created or cloud file written during planning.

## 1. Small implementation needed before deployment

The current restore-check deliberately requires a deletion journal. Do not invent
an empty journal for the live family DB or migrate it merely to run a backup test.
Add an explicit `snapshot-check` operation that restores/compares a signed snapshot
in the same guarded disposable container, without migrations/replay/activation.
Permit this mode only when the manifest has no account_deletions table; otherwise
require the existing journal-aware restore-check. Return snapshot-only verification
and `activated:false`, never deletion-recovery readiness.

Add a versioned daily wrapper/configuration example under services/api/ops:
backup -> snapshot-only restore check -> local encryption round trip -> publish
ciphertext -> protected local status. A later account-deletion rollout must switch
the pinned source revision and select the journal-aware path; it must not fall
back to snapshot-only verification if a required journal is unavailable.

Use exclusive locks, safe paths and reviewed immutable source/runtime IDs.
Preserve failed/new unverified backup artifacts as explicitly unverified if needed
for diagnosis; never replace the last-good status with a success on partial work.
After code/tests are complete, run a coordinated targeted validation pass before
copying approved code into a clean isolated Mac operations release directory.

## 2. Encryption and key recovery

Propose **age1.3.2**, official standalone binaries, installed in private user-owned
tools directories on Mac and Windows; no system PATH/admin/package-manager change.
No app dependency or Expo/native build change. Pin these official release assets:

| Platform | Asset | SHA256 from official GitHub release metadata |
| --- | --- | --- |
| Mac ARM64 | age-v1.3.2-darwin-arm64.tar.gz | e2020b073c44f692685a24d6abc378817eb81ffaaf49fd0531ef8565f767f2f5 |
| Windows AMD64 | age-v1.3.2-windows-amd64.zip | f48d8f8f9ebe903ab5027ed067652f2cc1db94bc206976430133b905dcd8e8c7 |

Verify downloaded bytes against pinned digests and verify tool version before use.
Official release provides separate transparency proofs; do not claim those proofs
were verified merely from the archive digest. Check for a security advisory before
actual installation; return for review if the selected version must change.

Why age: purpose-built file encryption with small keys and supported binaries on
both machines; no custom encryption implementation. Existing OpenSSL could be
assembled into a larger envelope/key pipeline but is less straightforward to
maintain correctly. rclone would add another runtime/OAuth setup. Existing Drive
Desktop plus age reuses the already configured sync without new cloud credentials.
Tradeoff: Drive Desktop is asynchronous; local queueing is not cloud verification.

Generate a strong backup HMAC/recovery secret and a distinct age identity using
secure generators. Keep both in private Mac configuration (0700 roots/0600 files),
with exact matching copies in a new owner-restricted Windows LocalAppData recovery
folder outside the repo, temporary folders, OneDrive and the Drive sync tree.
Verify Windows ACLs and byte equality without displaying key values. Age encryption
uses its public recipient; never put the private identity/key in command arguments,
chat, git, cloud packages or logs. Do not reuse SSH or Apple signing keys.

Use the backup secret only in the backup process for now. Do not enable account
deletion or modify the running API's environment. Preserve it for the later
reviewed API rollout. Loss of both computers still needs a separately user-managed
password-manager/offline key copy; do not claim that independent copy exists yet.

## 3. Fresh family snapshot and protected restore rehearsal

Read-only pin current DB/container/system identifier/revision; capture before-job
configuration and source hashes privately. Keep every existing backup and the
original script/LaunchAgent available for recovery.

Create a fresh signed family snapshot in a new private root. Run snapshot-check
in a new network-none disposable container/volume, with no API, published ports,
provider credentials or family mounts. Compare the signed schema/table fingerprints
fully; output only counts/hashes/status, never household rows. No live DB pause,
restore, migration or user/account deletion is needed.

The current widget schema is verified as it is, not a test of the account-deletion
migration. Dispose of the exact new restore container/volume. Retain the new
verified snapshot and protected verification receipt; no old snapshot is removed.

## 4. Encrypted Drive copy and actual read-back

Create only a new `Meal Planner encrypted` child of the already verified synced
legacy-backup folder. Reconfirm the remote parent by observed metadata and its
private/unshared ownership before creation. Record exact folder IDs privately.
If that folder is not actually synced or has changed ownership/access, stop this
cloud phase and return for review instead of selecting another destination.

Package only a verified snapshot/archive plus its signed manifest/verification
metadata. Encrypt locally with the public age recipient, then decrypt and compare
hashes locally before publishing. Use immutable opaque timestamp/UUID .age names;
no household names or in-place overwrite/version chain. Keep plaintext staging and
all private keys outside the synced tree. Publish completed ciphertext atomically.

Use the connected Drive tools to observe the exact encrypted file remotely, fetch
that file through Drive, and verify its ciphertext hash. This is an actual cloud
read, not a read of the Mac's synced local copy. Decrypt using the Windows recovery
identity and verify the manifest with the Windows HMAC-key copy. A protected Mac
rehearsal of that recovered archive must pass snapshot-check as well. Remove only
the newly created temporary decrypted test copies after validation.

No public link, recipient invitation or sharing broadening. Use existing free
quota only; never change billing. If quota/upload/sign-in fails, keep local backups
working and record offsite as pending/failed. Cap newly queued ciphertext at100MiB
and pause new cloud queueing if reached, without deleting existing copies.

Daily job may report `local_verified` and `offsite_queued`, not `cloud_verified`.
Cloud read-back confirmation has its own file ID/hash/observed time, recorded by
an actual connected-source check during rollout and subsequent release reviews.
Do not promise a bounded daily offsite RPO from Drive Desktop alone: stopped sync,
sign-out or quota exhaustion can delay it. Fully unattended remote verification
would require a separate approved API/auth/monitoring design. The recovery key
copies are independent of Drive; synced cloud files do not by themselves protect
against propagated deletion or loss of all key copies.

## 5. Change only the family backup schedule

After the local restore and first cloud recovery gates pass, preserve a private
copy of the original family backup LaunchAgent and helper. Change only that family
job to the new reviewed wrapper, keeping03:15 Arizona time. Use RunAtLoad for
login recovery with a recent-success guard to avoid unnecessary duplicate runs.
Preserve the existing awake job and other services. No new Codex automation.

Run once after switching; require successful backup/restore/encryption, bounded
private status/logs, exact source identity and family HTTPS health. Maintain
separate snapshot-only and deletion-recovery readiness flags. Freshness checks
surface backups older than26hours and cloud checks with their actual timestamps.
Use nonzero failures and a small rotated local log/status record; no unsolicited
email, messaging or external alert channel. API/DB Docker log policy is a later
service rollout, not changed by this backup-job switch.

If the new run fails, unload only the new definition and restore the original
family job. Keep all artifacts and family services intact. Do not roll a live
database backward or erase newly saved recipes/items to repair a backup job.

## Retention and deletion-journal gates remain separate

Generate the expanded dry-run inventory of old/new local, manual, Windows and
cloud copies; review exact candidate names/ages and trash/revisions later.
Approval here does not authorize permanent deletion/trashing of existing backups.
No maximum30day-retention claim until enforcement covers the known-copy inventory.

At current schema there is no live deletion history. Before enabling deletion,
finish durable off-host journal/checkpoint publication, key recovery and an explicit
acceptable loss-window/monitoring design. A signed matching old checkpoint cannot
prove no later account was deleted. Do not describe this rollout as zero-loss
account-deletion recovery or a complete public-release readiness pass.

## Validation and approval scope

Tests: snapshot-only mode refuses a deletion-bearing manifest, fingerprints match
real restores, wrong revision/target/key fail closed; encryption round trip,
tampered ciphertext/wrong key refusal, partial publication, duplicate startup,
Drive unavailable/queued-not-verified, bounded status and safe rollback. Run
synthetic tests first, then the expressly approved real read-only snapshot and
isolated restore. Verify original source/head/services unchanged after rehearsal.

Approval of this plan authorizes the described code/templates, exact free tool
installations, protected key generation/copy to both owned machines, real family
backup/isolated restore, encrypted copy/read-back in the verified private Drive
subfolder, and only the family backup-job switch after its gates pass. It does not
authorize broader provider/app/database rollout, sharing, paid resources or old
backup deletion. Present the actual outcomes and any unverified cloud/key limits.

## Official references checked November 11

- age release and official asset metadata:
  https://github.com/FiloSottile/age/releases/tag/v1.3.2
  https://api.github.com/repos/FiloSottile/age/releases/tags/v1.3.2
- File encryption/identity usage: https://github.com/FiloSottile/age
- Existing folder sync and propagation:
  https://support.google.com/drive/answer/10838124?hl=en
  https://support.google.com/drive/answer/13401938?hl=en
- Free account storage varies with shared usage; no paid upgrade:
  https://support.google.com/drive/answer/2375123?hl=en
- Trash is not immediate erasure:
  https://developers.google.com/workspace/drive/api/guides/delete
