"""Offline worker run only inside a new restore container's network namespace."""

import json
import os
import socket
import sys
from pathlib import Path

from .artifacts import RecoveryError, unseal
from .journal import validate_journal


def require_offline_network():
    # Some Docker Desktop kernels expose inactive tunnel devices even with
    # --network none. Enumerate real interfaces and require only loopback UP.
    active = {
        name
        for _, name in socket.if_nameindex()
        if int(Path("/sys/class/net", name, "flags").read_text().strip(), 16) & 1
    }
    if active != {"lo"}:
        raise RecoveryError("Recovery worker requires a loopback-only active network.")


def recover(document):
    # No credentials from the runner image/environment are accepted for recovery.
    for name in list(os.environ):
        if name.startswith(
            ("CLERK_", "ACCOUNT_", "DATABASE_", "GOOGLE_", "FIRESTORE_", "GCLOUD_")
        ):
            os.environ.pop(name, None)
    os.environ["ACCOUNT_DELETION_SECRET"] = document["key"]
    os.environ["DATABASE_URL"] = (
        "postgresql+psycopg://postgres@127.0.0.1:5432/meal_planner_recovery"
    )
    require_offline_network()
    backup = unseal(document["manifest"], "backup-v1")
    journal = validate_journal(
        document["journal"],
        document["checkpoint"],
        backup,
        scope=document["scope"],
        max_age_seconds=document["max_age_seconds"],
    )
    from alembic import command
    from alembic.config import Config
    from sqlalchemy import create_engine, text

    from meal_planner_api import account_deletion_ops as ops

    engine = create_engine(os.environ["DATABASE_URL"], hide_parameters=True)
    try:
        with engine.connect() as c:
            db, marker = c.execute(
                text(
                    "SELECT datname,shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()"
                )
            ).one()
            if db != "meal_planner_recovery" or marker != document["run"]:
                raise RecoveryError("Offline worker target ownership is invalid.")
        config = Config(str(Path.cwd() / "alembic.ini"))
        command.upgrade(config, "head")
        with engine.connect() as c:
            if (
                c.execute(text("SELECT version_num FROM alembic_version")).scalar_one()
                != journal["source"]["revision"]
            ):
                raise RecoveryError(
                    "Journal revision is incompatible with the migrated recovery schema."
                )
        result = ops.replay_ledger(engine, journal["ledger"])
        again = ops.replay_ledger(engine, journal["ledger"])
        if again["reapplied"] != 0:
            raise RecoveryError("Recovery replay was not idempotent.")
        with engine.connect() as c:
            for row in json.loads(journal["ledger"]["records"]):
                if c.execute(
                    text("SELECT 1 FROM users WHERE id=:id"),
                    {"id": row["replay_manifest"]["actor_id"]},
                ).scalar_one_or_none():
                    raise RecoveryError("An erased identity remains after replay.")
                receipt = c.execute(
                    text(
                        "SELECT state,provider_subject FROM account_deletions WHERE id=:id AND subject_digest=:digest"
                    ),
                    {"id": row["id"], "digest": row["subject_digest"]},
                ).one()
                if row["state"] == "completed" and (
                    receipt.state != "completed" or receipt.provider_subject is not None
                ):
                    raise RecoveryError(
                        "Recovered receipt is older than the authoritative deletion history."
                    )
        return {
            "offline_replay_verified": True,
            "authoritative_history_verified": False,
            "ready_for_operator_review": False,
            "activated": False,
            "provider_calls": 0,
            "loopback_only_network": True,
            "replay": result,
            "repeat_replay": again,
            "deleted_identities_absent": True,
        }
    finally:
        engine.dispose()


def main():
    try:
        document = json.loads(sys.stdin.buffer.read(64 * 1024 * 1024 + 1))
        result = recover(document)
        print(json.dumps(result))
    except Exception:  # noqa: BLE001 - process boundary must never expose data-bearing tracebacks
        # Never print a SQLAlchemy traceback or provider identifiers from recovery data.
        print(
            "Offline recovery verification failed; no target was activated.",
            file=sys.stderr,
        )
        raise SystemExit(1) from None


if __name__ == "__main__":
    main()
