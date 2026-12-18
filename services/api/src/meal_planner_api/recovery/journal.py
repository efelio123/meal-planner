"""Independent journal publication and operator-pinned recovery checkpoints."""

import hashlib
import hmac
import json
from datetime import timedelta

from .artifacts import (
    RecoveryError,
    canonical,
    exclusive,
    fresh,
    private_root,
    publish,
    read_json,
    safe_path,
    seal,
    secret,
    timestamp,
    unseal,
    utc_now,
    verify_backup,
)
from .postgres import fingerprints, identity, source_session

JOURNAL_ROWS = """SELECT coalesce(json_agg(row_to_json(t) ORDER BY created_at,id),'[]') FROM
(SELECT id::text,subject_digest,status_digest,provider_subject,state,created_at,completed_at,replay_manifest
FROM public.account_deletions ORDER BY created_at,id) t;"""


def publish_journal(docker, source, journal_root, checkpoint_root):
    a, b = private_root(journal_root), private_root(checkpoint_root)
    if a == b or a in b.parents or b in a.parents:
        raise RecoveryError(
            "Checkpoint root must be independent of the journal archive root."
        )
    with exclusive(a), exclusive(b), source_session(docker, source) as session:
        session.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;")
        actual = identity(session, source)
        rows = json.loads(session.query(JOURNAL_ROWS))
        count = int(session.query("SELECT count(*) FROM public.account_deletions;"))
        if len(rows) != count or len({r["id"] for r in rows}) != count:
            raise RecoveryError("Journal export is incomplete.")
        body = json.dumps(rows, sort_keys=True, default=str, separators=(",", ":"))
        inner = {
            "records": body,
            "signature": hmac.new(
                secret(), ("restore-ledger:" + body).encode(), hashlib.sha256
            ).hexdigest(),
        }
        exported_at = utc_now().isoformat()
        payload = {
            "format": 1,
            "scope": source.scope,
            "source": actual,
            "exported_at": exported_at,
            "record_count": count,
            "ledger": inner,
        }
        document = seal(payload, "recovery-journal-v1")
        checkpoint = seal(
            {
                "format": 1,
                "scope": source.scope,
                "source": actual,
                "exported_at": exported_at,
                "record_count": count,
                "journal_sha256": hashlib.sha256(canonical(document)).hexdigest(),
            },
            "recovery-checkpoint-v1",
        )
        session.query("COMMIT;")
        # Journal first, checkpoint last. An orphan export is not an authoritative checkpoint.
        journal = publish(a, "journal", {"ledger.json": canonical(document)})
        checkpoint = publish(
            b, "checkpoint", {"checkpoint.json": canonical(checkpoint)}
        )
        return journal / "ledger.json", checkpoint / "checkpoint.json"


def validate_journal(
    document, checkpoint, backup, *, scope, now=None, max_age_seconds=3600
):
    if not isinstance(max_age_seconds, int) or not 1 <= max_age_seconds <= 86400:
        raise RecoveryError("Journal freshness bound must be 1–86400 seconds.")
    p = unseal(document, "recovery-journal-v1")
    c = unseal(checkpoint, "recovery-checkpoint-v1")
    for field in ["format", "scope", "source", "exported_at", "record_count"]:
        if p.get(field) != c.get(field):
            raise RecoveryError(
                "Journal does not match the independently pinned checkpoint."
            )
    if p.get("authority") != c.get("authority"):
        raise RecoveryError("Journal authority evidence differs from its checkpoint.")
    if p.get("format") != 1 or p.get("scope") != scope or backup.get("scope") != scope:
        raise RecoveryError(
            "Journal source or deployment scope differs from the backup."
        )
    try:
        if any(
            p["source"][k] != backup["source"][k]
            for k in ["database", "system_id", "major"]
        ):
            raise RecoveryError("Journal source identity differs from the backup.")
    except (KeyError, TypeError):
        raise RecoveryError("Journal source identity is incomplete.") from None
    if c.get("journal_sha256") != hashlib.sha256(canonical(document)).hexdigest():
        raise RecoveryError("Journal contents differ from the pinned checkpoint.")
    fresh(p["exported_at"], now=now, max_age=timedelta(seconds=max_age_seconds))
    fresh(backup["snapshot_at"], now=now, max_age=timedelta(days=30))
    if timestamp(p["exported_at"]) < timestamp(backup["snapshot_at"]):
        raise RecoveryError("Journal predates the database snapshot.")
    try:
        body = p["ledger"]["records"]
        expected = hmac.new(
            secret(), ("restore-ledger:" + body).encode(), hashlib.sha256
        ).hexdigest()
        if not hmac.compare_digest(expected, p["ledger"]["signature"]):
            raise ValueError()
        rows = json.loads(body)
        if len(rows) != p["record_count"] or len({r["id"] for r in rows}) != len(rows):
            raise ValueError()
        for row in rows:
            if row["state"] not in {"pending", "completed"} or (
                row["state"] == "completed" and row["provider_subject"] is not None
            ):
                raise ValueError()
    except (KeyError, TypeError, ValueError):
        raise RecoveryError("Journal records or inner signature are invalid.") from None
    return p


def _restore_and_compare(target, snapshot_root, backup):
    target.restore(snapshot_root / "backup.dump")
    with target.session() as session:
        session.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;")
        if fingerprints(session) != backup["fingerprints"]:
            raise RecoveryError(
                "Restored schema/data fingerprints differ from the source snapshot."
            )
        session.query("COMMIT;")


def snapshot_check(
    docker, snapshot_root, *, scope, postgres_image, runner_image, code_root
):
    """Pre-deletion schema only. Never manufactures a journal or migrates a DB."""
    from .postgres import OwnedRestore

    snapshot_root = safe_path(snapshot_root)
    backup = verify_backup(snapshot_root, now=utc_now())
    if backup["scope"] != scope:
        raise RecoveryError("Snapshot belongs to another deployment scope.")
    if "account_deletions" in backup["fingerprints"]["tables"]:
        raise RecoveryError(
            "Deletion-bearing snapshots require journal-aware recovery."
        )
    with OwnedRestore(docker, postgres_image, runner_image, code_root) as target:
        _restore_and_compare(target, snapshot_root, backup)
    return {
        "snapshot_verified": True,
        "deletion_replay_verified": False,
        "activated": False,
        "disposable_target_removed": True,
    }


def restore_check(
    docker,
    snapshot_root,
    journal_file,
    checkpoint_file,
    *,
    scope,
    postgres_image,
    runner_image,
    code_root,
    max_age_seconds=3600,
):
    from .postgres import OwnedRestore

    snapshot_root = safe_path(snapshot_root)
    journal_file, checkpoint_file = safe_path(journal_file), safe_path(checkpoint_file)
    if (
        snapshot_root in journal_file.parents
        or snapshot_root in checkpoint_file.parents
        or journal_file.parent == checkpoint_file.parent
    ):
        raise RecoveryError(
            "Recovery history and checkpoint must be independent of the snapshot."
        )
    manifest = read_json(snapshot_root / "manifest.json")
    backup = verify_backup(snapshot_root, now=utc_now())
    document, checkpoint = read_json(journal_file), read_json(checkpoint_file)
    validate_journal(
        document, checkpoint, backup, scope=scope, max_age_seconds=max_age_seconds
    )
    with OwnedRestore(docker, postgres_image, runner_image, code_root) as target:
        _restore_and_compare(target, snapshot_root, backup)
        result = target.worker(
            {
                "manifest": manifest,
                "journal": document,
                "checkpoint": checkpoint,
                "scope": scope,
                "max_age_seconds": max_age_seconds,
                "key": secret().decode(),
            }
        )
    if (
        not result.get("offline_replay_verified")
        or result.get("activated") is not False
    ):
        raise RecoveryError("Recovery worker did not complete its verification.")
    return {
        **result,
        "disposable_target_removed": True,
        "snapshot_fingerprints_match": True,
    }
