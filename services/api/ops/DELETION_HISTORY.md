# Independent deletion-history operations

Source implementation only. The approved plan is docs/plans/durable-deletion-history.md.
No cloud project, credential, family migration or live scheduler is created by
this source. Keep the family API at its accepted release until a separate rollout.

## Runtime requirements

API Python3.13+ and operator Python3.14 are validated separately. The locked
google-cloud-firestore2.34.1/google-auth2.62.2 clients use explicit pinned-project
service credentials, the normal firestore.googleapis.com TLS endpoint, public
GAPIC transaction APIs, retry=None and per-RPC/overall deadlines. Ambient ADC and
emulator routing are not fallback authority. No Firebase client SDK is shipped.

The new additive deletion_history migration creates account_deletion_publications.
It must not be applied to any family/shared database by a test command. Existing
deletion receipts require explicit bootstrap review before enabling this mode;
missing publication rows do not imply remote durability.

Install native Linux age1.3.2 into a newly reviewed API image at build time:

~~~sh
python services/api/ops/install_age.py --output /opt/meal-planner/age
~~~

The installer selects only pinned AMD64/ARM64 archives, checks SHA256 and extracts
a regular age binary to an exclusive path. No private encryption key is needed
inside the API: only the native public recipient, extracted executable hash and
the existing HMAC key. The --include-keygen flag is for disposable test images.
Do not use the Mac binary in Linux or an unreviewed executable from PATH.

Copy deletion-history-config.example.json to owner-private configuration with real
reviewed project, authority ID, scope, epoch, database identity and binary hash.
Set ACCOUNT_DELETION_HISTORY_CONFIG to that protected file and load the matching
ACCOUNT_DELETION_SECRET privately. No keys/tokens/config values in command-line
arguments, chat, repo, .env samples, cloud documents or logs.

## Provider setup gate

Before creating anything, review exact project/region, Spark no-billing status,
dedicated IAM identities, credentials, quotas and a synthetic-only namespace.
Never link billing/credits or enable paid features. Use one default Standard
Firestore database; application rules deny all mobile/web access.

Server clients use IAM. The runtime role needs only datastore.entities.get/list/
create/update and datastore.databases.get for transactions. It has no deletion,
IAM, project-owner/editor or backup/restore powers. Scope it to the dedicated
recovery project and verify the effective policy with a real pilot. A read-only
operator identity can inspect/export; fencing/setup need an explicitly reviewed
writer identity. No new identity is issued by running unit tests.

Use only opaque IDs and encrypted signed records. Checkpoints bind source, epoch,
sequence and the exact record/hash set. The reviewed bound is512 records per
authority, <=128KiB canonical plaintext and <=256KiB ciphertext per record.
Reaching a bound stops new work for review, never silently drops history.

## Request and repair states

- SQL choices/ownership/recent-auth checks run first. The complete encrypted PREPARED
  record and its signed open marker must commit remotely and pass readback before
  app erasure begins. A failed/lost acknowledgement rolls back local work.
- The same request ID reconciles an ambiguous prepare. Changing household data
  still requires renewed impact review. Never make a new ID erase an old marker.
- After the local erasure commit, publication advances to accepted and only then
  provider cleanup runs. Completed is shown only after provider cleanup and final
  off-host publication confirm. Cloud callbacks never run SQL or Clerk operations.
- The SQL retry worker handles provider/publication independently with backoff.
  Its existing startup/five-minute schedule is prepared, not enabled here.
  It also reads bounded head status: open-operation count, oldest open time,
  sequence and recovery-fence state; no plaintext subjects or household data.
- Pending records retain protected provider data only until confirmed completion.
  Updating the current cloud record removes that data from its completed payload;
  the app does not retain old payload revisions as an audit trail. Physical
  provider storage behavior and historical archive retention remain separate.
- A prepared marker with no local row is deliberately not auto-aborted. A local
  SQL rollback, crash, expired review token or uncertain commit may need explicit
  operator reconciliation. Never clear it using an older restored DB or merely
  because it is old. There is no automatic orphan-clear/fence-release command.
- The previous age-only90day deletion-receipt purge is removed. Minimal completed
  receipt expiry requires review of remote state and all retained database copies.

## Operator commands (pilot/rollout approval still required)

From services/api, use the locked environment. The config's key_file is loaded for
only this operator process and its prior environment is restored afterward.

~~~sh
uv run --frozen python -m meal_planner_api.recovery history-status --config /private/history.json
uv run --frozen python -m meal_planner_api.recovery history-initialize \
  --config /private/history.json --acknowledge-empty-authority
uv run --frozen python -m meal_planner_api.recovery history-fence \
  --config /private/history.json --output-root /private/fences
uv run --frozen python -m meal_planner_api.recovery history-recover \
  --config /private/history.json --fence-file /private/fences/fence-ID/fence.json \
  --snapshot /private/snapshot-ID --journal-root /private/current-history \
  --checkpoint-root /private/current-authority
~~~

Initialize is explicit and refuses any existing head. Status does not initialize.
Fencing refuses unresolved prepared operations; it blocks further publication and
new deletion acceptance until an explicitly reviewed cutover/reconciliation.

Recovery reads the pinned live authority under a consistent transaction, verifies
the complete record set and decrypts it with the independent operator identity.
It writes a signed current journal/checkpoint in separate private roots, runs the
existing network-none full restore/migrate/replay, then rechecks the same fenced
head. No cloud/provider credentials or network enter the offline worker.

Bare restore-check verifies offline replay only: ready_for_operator_review:false
and authoritative_history_verified:false. Only successful history-recover combines
current authority with offline verification and returns operator readiness.
All paths return activated:false; the fence stays held. Never switch the live
database from this command. Loss of a fence receipt requires explicit recovery
review; do not remove authority state to regain availability.

## Remaining gates

The real Spark/IAM/credential/network pilot and phone messages are not proved by
a fake transport. Native ciphertext/replay tests are separate from provider smoke.
Do not promise blanket zero-loss recovery: uncertain operations stop readiness.

Before family deployment, verify source bindings and key copies, bootstrap any
historical receipts, configure journal-aware daily backup verification, resolve
legacy/cloud retention and Docker-log policy, take a fresh verified backup and
approve the exact API/migration/retry-job rollout. The current pre-deletion daily
wrapper intentionally refuses deletion-bearing snapshots; do not switch its
source revision and bypass that guard.

No tests delete family accounts, change public hosting/sharing, create paid
resources or expire existing backups. The independent offline/password-manager
key copy remains user-managed and unverified.
