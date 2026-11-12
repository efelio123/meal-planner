"""SQL/publication coordination. No network fallback or implicit authority setup."""

from fastapi import HTTPException
from sqlalchemy import text

from .recovery.artifacts import RecoveryError
from .recovery.authority import configured, normalize
from .recovery.postgres import IDENTITY_SQL

ROW_SQL = """SELECT id::text,subject_digest,status_digest,provider_subject,state,
created_at,completed_at,replay_manifest FROM account_deletions WHERE id=:id"""


def require_schema(c):
    if not c.execute(
        text("SELECT to_regclass('account_deletion_publications') IS NOT NULL")
    ).scalar_one():
        raise HTTPException(
            503,
            {
                "code": "ACCOUNT_DELETION_UNAVAILABLE",
                "message": "Account deletion is temporarily unavailable. Please try again later.",
            },
        )


def backend(engine=None):
    return configured()


def _source(c, authority):
    actual = c.execute(text(IDENTITY_SQL)).scalar_one()
    if isinstance(actual, str):
        import json

        actual = json.loads(actual)
    if actual != authority.source:
        raise RecoveryError(
            "Database identity differs from deletion recovery configuration."
        )


def prepare(c, row, authority):
    _source(c, authority)
    authority.publish(normalize(dict(row)), "prepared")
    c.execute(
        text("INSERT INTO account_deletion_publications(deletion_id) VALUES(:id)"),
        {"id": row["id"]},
    )


def synchronize(engine, identifier):
    """Serialize by job, publish exactly its durable SQL state, then confirm locally."""
    try:
        authority = backend(engine)
        with engine.begin() as c:
            c.execute(text("SET LOCAL lock_timeout='5s'"))
            c.execute(
                text("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))"),
                {"key": "deletion-publication:" + str(identifier)},
            )
            _source(c, authority)
            row = c.execute(text(ROW_SQL), {"id": identifier}).mappings().one_or_none()
            if row is None:
                # Absence in this DB never clears a remote prepared marker.
                raise RecoveryError(
                    "Deletion publication has no authoritative local row."
                )
            stage = "completed" if row["state"] == "completed" else "accepted"
            publication = c.execute(
                text(
                    "SELECT phase FROM account_deletion_publications WHERE deletion_id=:id FOR UPDATE"
                ),
                {"id": identifier},
            ).scalar_one_or_none()
            if publication is None:
                raise RecoveryError(
                    "Deletion lacks its prepared publication bookkeeping."
                )
            if publication == stage:
                return True
            authority.publish(normalize(dict(row)), stage)
            c.execute(
                text("""UPDATE account_deletion_publications SET phase=:phase,
                confirmed_at=clock_timestamp(),last_error=NULL WHERE deletion_id=:id"""),
                {"id": identifier, "phase": stage},
            )
        return True
    except Exception:  # noqa: BLE001 - never leak SQL/provider/cloud payloads
        with engine.begin() as c:
            if not c.execute(
                text("SELECT to_regclass('account_deletion_publications') IS NOT NULL")
            ).scalar_one():
                return False
            c.execute(
                text("""UPDATE account_deletion_publications SET attempts=attempts+1,
                last_error='recovery_unavailable',next_attempt_at=clock_timestamp()
                +make_interval(secs=>LEAST(3600,15*power(2,LEAST(attempts,8)))::integer)
                WHERE deletion_id=:id"""),
                {"id": identifier},
            )
        return False


def public_state(c, row):
    require_schema(c)
    if row["state"] != "completed":
        return {k: row[k] for k in ("state", "created_at", "completed_at")}
    confirmed = c.execute(
        text(
            "SELECT phase='completed' FROM account_deletion_publications WHERE deletion_id=:id"
        ),
        {"id": row["id"]},
    ).scalar_one_or_none()
    return {
        "state": "completed" if confirmed else "pending",
        "created_at": row["created_at"],
        "completed_at": row["completed_at"] if confirmed else None,
    }
