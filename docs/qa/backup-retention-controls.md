# Backup retention controls: implementation and read-only review

November 11, 2026 (Arizona). Felipe approved the scoped plan in
../plans/backup-retention-controls.md. Implementation commit: 70764f8 on
codex/backup-retention-controls, from approved plan bf29258.

## Delivered

- Immutable signed catalogue entries bind a verified snapshot to its original
  signed time, source, manifest/dump hashes and optional queued ciphertext.
  Full isolated verification and target cleanup are prerequisites for recording.
  Separate verified/queued entries preserve evidence if encryption or queueing
  fails. No queued copy is described as cloud-verified.
- Signed one-hour previews group the same generation across known local,
  encrypted, independently observed cloud and matching-byte manual copies.
  Unsigned/manual age remains unknown and review-required. Exact hash equality
  can link bytes without authenticating a manual file's original creation date.
- Explicit local apply requires an approved signed-report SHA256 plus an execute
  flag. It rechecks live source identity, recent successful backup, catalogue/
  configuration, protected generations and file/directory identities/hashes.
  The newest verified local/offsite generations, including timestamp ties, are
  protected. Unknown manual files and synced ciphertext are never apply targets.
- Owner-private POSIX directory handles, no-follow opens and private same-filesystem
  quarantine limit removal to exact approved regular single-link files.
  Unexpected contents, moved/replaced directories, links, stale approvals and
  partial/conflicting state fail closed. No recursive directory deletion.
- Signed bounded receipts permit retry after interruption. Absence between unlink
  and receipt update is reported as uncertain after an owned intent, not a proven
  deletion count. Remaining batch work stops if recovery safety changes.
- Windows expiry is deliberately unsupported: preview/inventory work, but apply
  refuses before mutation when required directory-relative primitives are absent.
  See services/api/ops/RETENTION.md and its configuration example.

The new source does not change the existing Mac LaunchAgent or its pinned release.
No cleanup scheduler, unattended cloud credentials, API/schema change, phone build,
live account deletion, cloud write/share change or paid resource was introduced.

## Coordinated validation

- **Mac: 104 passed, zero failures/errors/skips**, 113.31 seconds:
  37 artifact/control cases, 15 native daily/encryption cases, 42 retention cases
  and 10 real disposable PostgreSQL 17 scenarios.
- Retention checks cover exact 30-day and timezone boundaries, mutable mtimes,
  protection ties, unverified/changed remote bytes, missing receipts, corrupt/
  foreign/partial catalogue entries, manual-byte grouping, stale/future reports,
  explicit approval/platform guards, changed source/config/files/directories,
  extra contents, concurrent apply, links/hardlinks and private permissions.
- Native destructive checks used only fictional private temporary roots. Actual
  outcomes include exact-file-only removal, no-op apply, idempotent retries,
  interruption after move and unlink, accurate uncertain-absence accounting,
  reappearing content refusal and mid-batch backup failure.
- Real PostgreSQL integration records a catalogue entry only after a successful
  populated snapshot restore/comparison, preserving the deletion-bearing-schema
  refusal. Existing migration/replay scenarios still pass.
- **Windows: 76 passed, 18 skipped**, 23.37 seconds. Seventeen require POSIX native
  expiry; one existing link test needs host symlink permission. All 18 run and pass
  in the Mac result. The Windows run predates import/format-only corrections;
  the Mac run covers the final committed source.
- Targeted Ruff/import/format and whitespace checks pass. The full business API
  suite, hosted CI and mobile UI/native builds were unrun for this operations
  slice; earlier full-suite results are historical, not a new validation claim.

Mac test source/log/JUnit evidence is retained in the private operations test
release. Synthetic databases/volumes, test data and portable test-support working
copies were removed after validation. The source archive and evidence remain;
no family backup was removed.

## Actual read-only family report

The report was created at 2026-11-12T02:14:59Z (November 11, 19:14 Arizona).
Private configuration/report/evidence live under the Mac recovery root in
retention-review-dPLW78Pf. Windows retains companion inventory/test summaries in
its owner/SYSTEM-only LocalAppData recovery directory. Do not commit these files.

| Inventory area | Observed result | Disposition |
| --- | --- | --- |
| Signed family snapshot | One generation, from the prior actual restore/cloud-recovery acceptance | Protected; no expiry candidate |
| Older Mac family archives | 39 dumps across the existing/nested family roots | Review-required provenance; all preserved |
| Known Windows development dump | One existing 98,469-byte archive; refreshed SHA256 and original receipt metadata | Review-required; preserved |
| Dedicated Drive child | One encrypted 123,096-byte object | Current bytes match prior independently recovered copy; preserved |
| Drive revisions of that object | One observed revision, keepForever false | Recorded; preserved |
| Scoped Drive trash | Search returned no active match even for the known active binary file | Enumeration unreliable; incomplete, not a claim of empty trash |
| Executable local candidates | Zero | No apply requested or run |

Bootstrap catalogue metadata was created only for the exact already verified
snapshot/ciphertext: the signed prior receipt's snapshot ID/hash, successful
isolated restore and Windows-key verification had to match. No verification was
invented for legacy files. This writes private review metadata, not backup data
or a live daily catalogue/job configuration.

The active folder listing and revision read came from connected Drive tools.
A fresh authenticated Drive download matched the previously restore-verified
ciphertext SHA256; its temporary downloaded bytes were then removed. No plaintext
cloud recovery or new upload was necessary for this inventory.

The actual signed preview reports cloud_inventory_incomplete and
end_to_end_retention_enforced:false. It does not authorize deletion, even if an
old file later reaches an expiry age. A report expires after one hour and needs
regeneration/review before any future apply.

## Operational boundary and next review

After tests/inventory, family HTTPS health is ok, the source revision remains
widget_devices, the live backup plist hash is unchanged and launchd still points
to the earlier accepted backup-rollout release with exit0. No labeled disposable
recovery containers/volumes remain.

Before live expiry: establish legacy provenance or approve exact manual candidates,
reliably inspect the scoped cloud trash/revisions, regenerate an unblocked review
package and obtain approval of concrete deletions/activation. Deploying the new
daily catalogue writer also needs that scoped rollout; the family job has not
been switched to this source.

Unattended remote expiry still needs an approved authentication/monitoring design.
Minimal receipt purging, durable off-host deletion-history/checkpoints, its accepted
loss window, API/DB log policy and independent offline key recovery remain separate
gates. No maximum 30-day retention or zero-loss recovery claim is made.
