# Local backup/recovery tooling

Run from `services/api` using the locked project environment:
`uv run --frozen python -m meal_planner_api.recovery --help`.
There is no upload, schedule, service-start or restore-activation command.
The separate retention-apply command requires an explicitly approved signed
report and execute flag; it has not been activated on family data. See RETENTION.md.
These tools are not installed on the family Mac by committing this directory.

## Prerequisites and private inputs

- PostgreSQL **17** source with local `psql`/`pg_dump` available in its existing
  Docker DB container; container-local source user needs permission to read all
  public tables and `pg_control_system`. Expected revision/system identifier
  must be explicitly pinned. The helper never changes source data.
- Docker CLI available to the operator. Restore uses local cached PostgreSQL17
  and API-runtime images; `docker inspect` resolves immutable IDs first. No pulls
  or package installations are performed by these tools.
- Operator Python can run the installed API package. Worker image must have the
  project's dependencies and `/app/services/api/.venv/bin/python` (the existing
  API image layout). Use a reviewed image, not an arbitrary downloaded runner.
- Private environment variable `ACCOUNT_DELETION_SECRET`, at least 32 characters,
  matching the account-deletion key used by the source. Load it from protected
  operational configuration, never command arguments or committed files. The
  recovery worker receives it on stdin, not in Docker arguments/environment.
- Private roots mode0700 and input/artifact files0600 on Unix. On Windows, use an
  owner-restricted directory/ACL; POSIX chmod is not a Windows ACL guarantee.
- A clean code bundle with `services/api/src`, `services/api/alembic.ini` and
  `db/migrations` from the reviewed release. Do not mount working copies containing
  private environment files. Worker bind mount is read-only.

Private source JSON (illustration only, not a usable family configuration):

```json
{
  "container": "owned-postgres-container",
  "database": "expected_database",
  "user": "backup_operator",
  "scope": "stable-deployment-id",
  "revision": "account_deletion",
  "system_id": "expected-postgresql-system-identifier"
}
```

The scope must remain stable across backup generations. A PostgreSQL system
identifier changes when moving to a new cluster; review that transition rather
than relaxing identity checks. No secrets belong in this JSON.

## Backup

```sh
uv run --frozen python -m meal_planner_api.recovery backup \
  --source-config /private/source.json --output-root /private/snapshots
```

A persistent read-only repeatable-read transaction exports a PostgreSQL snapshot.
The table fingerprints and `pg_dump --snapshot` use that same transaction view.
A signed manifest records source identity, schema revision, UTC snapshot time,
archive size/SHA256 and schema/data fingerprints. Table JSON is hashed inside
PostgreSQL (rows never printed); it includes nulls, duplicate rows and ordering
normalization. Schema checks cover columns/defaults, constraints, indexes,
triggers, policies, routines, views, enum and sequence definitions in public.

This is tailored to the current small public-schema application: fingerprints
aggregate table data in PostgreSQL memory, not a large-database streaming system.
Sequence *definitions* are checked; concurrently changing sequence counters are
not MVCC snapshot data and are not fingerprinted. No cluster roles/global objects
are backed up; restore intentionally omits original owners/privileges. Changes to
schema ownership, unusual external/extension dependencies or a larger dataset
need a reviewed recovery plan, not an assumed generic full-cluster backup.

Archives are published only after pg_dump and archive-catalog checks succeed.
Manifest publication is atomic via a fresh directory rename; data files are
fsynced before publication. Exclusive operation locks refuse concurrency/stale
locks rather than guessing a previous process died. Never remove a lock until
its owner is independently checked. Catalog validation is not a full restore:
backup output explicitly reports `restore_verified: false`.

## Independently preserve deletion history

After deployment has the account-deletion schema:

```sh
uv run --frozen python -m meal_planner_api.recovery export-journal \
  --source-config /private/source.json --output-root /private/journals \
  --checkpoint-root /another/private/authority
```

The source is read in one repeatable snapshot; row count/unique IDs are verified.
Exports contain the existing signed replay ledger plus a scoped signed envelope.
An independently stored signed checkpoint pins its exact hash, export time,
source and count. Publish journal first, checkpoint last; a failed export must
not bless an empty/incomplete journal. Completed rows have no raw provider
identifier. Pending recovery records can contain one: treat these as protected
personal data. Compression and signing do not encrypt anything.

**Freshness is an operational assertion, not magic rollback detection.** An
operator must supply the newest authoritative checkpoint from the independent
recovery store. A matching old journal/checkpoint pair could still pass within
the permitted age if both were rolled back. These local tools cannot prove
that no deletion occurred after export or survive loss of all copies. Production
publication frequency, monitoring, off-host durability and acceptable loss window
remain unapproved operational decisions. Do not claim zero-loss recovery.

## Full isolated restore and replay

```sh
uv run --frozen python -m meal_planner_api.recovery restore-check \
  --snapshot /private/snapshots/snapshot-ID \
  --journal /private/journals/journal-ID/ledger.json \
  --checkpoint /another/private/authority/checkpoint-ID/checkpoint.json \
  --scope stable-deployment-id --postgres-image postgres:17.11-alpine \
  --runner-image reviewed-api-runtime --code-root /clean/reviewed/source
```

No database URL/target container is accepted. The tool creates a unique labeled
volume and PostgreSQL container with `--network none`, no published ports and
no family mounts. A one-shot worker shares only that loopback network namespace;
its filesystem/code are read-only and it has no Linux capabilities. It clears
provider credential variables and checks only loopback is active (inactive kernel tunnel devices are permitted).
Disposable local trust authentication applies only inside this isolated test
namespace, not the source or any family database.

Before replay: validate archive/manifest, source/scope, pinned journal/checkpoint,
counts/signatures, export after snapshot, and age. Default journal maximum age
is one hour; explicit bounds may range 1–86400 seconds. Snapshots older than30days
are refused. This safety policy does not itself enforce deletion of old files.

Restore uses transactional pg_restore/exit-on-error. Compare restored table and
schema fingerprints before offline migration to the reviewed head. Verify that
head matches journal revision, replay original successor/content decisions and
repeat replay to check idempotence. Assert erased actors absent and authoritative
completed receipts applied. Newer completed receipts clear old pending provider
identifiers; old pending history cannot regress completed receipts. Conflicting
receipts or missing successors fail closed. There is no Clerk API call.

Both success/failure paths clean only the exact owned container/volume after
label, ID, mount and network checks. If cleanup identity checks fail, refuse
cleanup and leave those resources for operator inspection; never run broad Docker
prune. On SIGKILL/host loss, inspect the exact `meal-planner-recovery-run` labels
and private attempt context before cleaning any orphan. A successful check returns
`ready_for_operator_review: true`, `activated: false`; the disposable target is
removed. It never opens/restores the live family service.

## Retention preview only

```sh
uv run --frozen python -m meal_planner_api.recovery inventory \
  --scope stable-deployment-id --root /private/snapshots \
  --root /private/journals --root /another/private/authority \
  --root /private/known-manual-backups
```

Use signed snapshot time, not mutable mtime or a filename. At age>=30days,
verified owned database snapshots are `would_expire`; completed minimal history
is previewed at age>=90days. Pending history is `pending_history_review`.
Unknown/manual copies are `unmanaged_copy`, and wrong-scope/bad-signature/future
manifests are untrusted. Symlinks/junctions/path escapes are refused. A pending
history review is not permission for indefinite retention or a public expiry
promise. The inventory surfaces those exceptions for a separate policy decision.

`backup_freshness` is fresh/stale (26-hour threshold) or unverified for no verified
snapshots. Exit success means inventory completed, not that every backup is fresh;
inspect this field and all untrusted/unmanaged entries. No pruning/apply mode
exists. Include nested release copies and known Windows files, and separately
review remote trash/revisions before promising an end-to-end retention period.

## Validation / deployment

Unit tests: `uv run --frozen pytest tests/test_recovery_artifacts.py`.
Real Docker tests are explicit opt-in with private test-only recovery key,
`MEAL_PLANNER_RECOVERY_TESTS=1`, local `RECOVERY_POSTGRES_IMAGE` and
`RECOVERY_RUNNER_IMAGE`. Run `tests/test_recovery_postgres.py` from a clean code
bundle on a Docker-capable host. Tests bootstrap only new network-none databases,
seed fictional people, take a real old-schema dump, erase synthetic accounts,
export independent journals and destroy the original source before recovery.
Nothing reads family data or credentials.

The November 11 Mac rollout completed signed daily backup/restore checks, an
initial verified encrypted cloud recovery and protected Mac/Windows keys. See
docs/qa/mac-backup-rollout.md from the repository root. Finite effective log
retention, reviewed old-copy expiry and durable off-host deletion history remain
separate gates. The new retention implementation adds tested controls and preview,
not live expiry. No scheduled job or cloud transfer is enabled by running tests.

Official documentation checked against PostgreSQL17 and Python3.13:
- https://www.postgresql.org/docs/17/app-pgdump.html
- https://www.postgresql.org/docs/17/functions-admin.html
- https://www.postgresql.org/docs/17/app-pgrestore.html
- https://docs.docker.com/engine/network/drivers/none/
- https://docs.python.org/3.13/library/os.html#os.open

- https://docs.python.org/3.13/library/socket.html#socket.if_nameindex
