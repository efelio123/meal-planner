"""Offline operator tools. Never run restoration while API/widget traffic is enabled."""

import argparse
import hmac
import json
from pathlib import Path

import httpx
from clerk_backend_api.models import ClerkBaseError
from sqlalchemy import text

from meal_planner_api import account_deletion as deletion
from meal_planner_api.auth import CurrentIdentity, get_clerk_client
from meal_planner_api.database import get_engine


def export_ledger(engine):
    with engine.connect() as c:
        rows = [
            dict(row)
            for row in c.execute(
                text("""SELECT id::text,subject_digest,status_digest,
            provider_subject,state,created_at,completed_at,replay_manifest FROM account_deletions
            ORDER BY created_at,id""")
            ).mappings()
        ]
    body = json.dumps(rows, sort_keys=True, default=str, separators=(",", ":"))
    return {"records": body, "signature": deletion.digest("restore-ledger:" + body)}


def replay_ledger(engine, ledger):
    body = ledger["records"]
    if not hmac.compare_digest(
        ledger["signature"], deletion.digest("restore-ledger:" + body)
    ):
        raise ValueError(
            "Deletion ledger signature is invalid; restore remains offline."
        )
    rows = json.loads(body)
    count = 0
    with engine.begin() as c:
        c.execute(text("SET LOCAL lock_timeout='10s'"))
        for row in rows:
            manifest = row["replay_manifest"]
            existing = (
                c.execute(
                    text(
                        "SELECT subject_digest,status_digest,replay_manifest FROM account_deletions WHERE id=:id FOR UPDATE"
                    ),
                    {"id": row["id"]},
                )
                .mappings()
                .one_or_none()
            )
            if existing and (
                existing["subject_digest"] != row["subject_digest"]
                or existing["status_digest"] != row["status_digest"]
                or existing["replay_manifest"] != manifest
            ):
                raise ValueError(
                    "Restored deletion receipt conflicts with the authoritative journal."
                )
            actor = (
                c.execute(
                    text(
                        "SELECT id::text,normalized_email,identity_provider,identity_subject FROM users WHERE id=:id"
                    ),
                    {"id": manifest["actor_id"]},
                )
                .mappings()
                .one_or_none()
            )
            if actor:
                identity = CurrentIdentity(
                    actor["identity_provider"], actor["identity_subject"]
                )
                if deletion.subject_digest(identity) != row["subject_digest"]:
                    raise ValueError(
                        "Restored identity differs from deletion ledger; operator review required."
                    )
                for home in deletion._home_ids(c, actor):
                    c.execute(
                        text("SELECT id FROM households WHERE id=:id FOR UPDATE"),
                        {"id": home},
                    )
                c.execute(
                    text("SELECT id FROM users WHERE id=:id FOR UPDATE"),
                    {"id": actor["id"]},
                )
                homes, _ = deletion._snapshot(c, actor)
                decisions = {d["household_id"]: d for d in manifest["choices"]}
                for home in homes:
                    choice = decisions.get(home["id"])
                    if choice is None or (
                        home["delete_household"]
                        and not choice["delete_household_acknowledged"]
                    ):
                        raise ValueError(
                            "Restored household differs from the reviewed deletion; operator review required."
                        )
                    successor = choice.get("successor_membership_id")
                    if home["requires_successor"] and successor not in {
                        m["id"] for m in home["successors"]
                    }:
                        raise ValueError(
                            "The chosen successor is absent from this backup; operator review required."
                        )
                    if successor and successor not in {
                        m["id"] for m in home["successors"]
                    }:
                        raise ValueError(
                            "The recorded ownership transfer cannot be safely replayed."
                        )
                deletion._erase_app_data(c, actor, homes, decisions)
                count += 1
            c.execute(
                text("""INSERT INTO account_deletions(id,subject_digest,status_digest,provider_subject,
                state,created_at,completed_at,replay_manifest) VALUES(:id,:subject_digest,:status_digest,
                :provider_subject,:state,:created_at,:completed_at,CAST(:manifest AS jsonb))
                ON CONFLICT(id) DO UPDATE SET
                state=CASE WHEN account_deletions.state='completed' THEN 'completed' ELSE EXCLUDED.state END,
                provider_subject=CASE WHEN account_deletions.state='completed' OR EXCLUDED.state='completed' THEN NULL ELSE EXCLUDED.provider_subject END,
                completed_at=COALESCE(account_deletions.completed_at,EXCLUDED.completed_at)"""),
                {**row, "manifest": json.dumps(manifest)},
            )
            if c.execute(
                text("SELECT to_regclass('account_deletion_publications') IS NOT NULL")
            ).scalar_one():
                c.execute(
                    text("""INSERT INTO account_deletion_publications
                    (deletion_id,phase,confirmed_at) SELECT id,
                    CASE WHEN state='completed' THEN 'completed' ELSE 'accepted' END,
                    CURRENT_TIMESTAMP FROM account_deletions WHERE id=:id
                    ON CONFLICT(deletion_id) DO UPDATE SET
                    phase=CASE WHEN account_deletion_publications.phase='completed'
                    THEN 'completed' ELSE EXCLUDED.phase END"""),
                    {"id": row["id"]},
                )
    return {"reapplied": count, "receipts": len(rows)}


def reconcile(engine, *, disable_bypass=False):
    # Read-only by default: report counts, never names, email or provider IDs.
    with engine.connect() as c:
        users = list(
            c.execute(
                text(
                    "SELECT identity_subject FROM users WHERE identity_provider='clerk' AND deleted_at IS NULL"
                )
            ).scalars()
        )
    missing = bypass = unavailable = 0
    for subject in users:
        try:
            profile = get_clerk_client().users.get(
                user_id=subject, timeout_ms=10000, retries=None
            )
            if getattr(profile, "delete_self_enabled", False):
                bypass += 1
                if disable_bypass:
                    get_clerk_client().users.update(
                        user_id=subject,
                        delete_self_enabled=False,
                        timeout_ms=10000,
                        retries=None,
                    )
        except (
            ClerkBaseError,
            httpx.RequestError,
            TimeoutError,
            OSError,
            RuntimeError,
            ValueError,
        ) as error:
            codes = [
                e.code for e in getattr(getattr(error, "data", None), "errors", [])
            ]
            if getattr(error, "status_code", None) == 404 and any(
                code in {"resource_not_found", "user_not_found"} for code in codes
            ):
                missing += 1
            else:
                unavailable += 1
    return {
        "checked": len(users),
        "missing_provider_users": missing,
        "self_delete_enabled": bypass,
        "unavailable": unavailable,
    }


def prepare_missing(engine, subject):
    identity = CurrentIdentity("clerk", subject)
    deletion.require_provider_absent(identity)
    preview = deletion.preview(identity, engine)
    return {
        "provider_subject": subject,
        "request_id": preview["request_id"],
        "preview_token": preview["preview_token"],
        "review": preview,
        "acknowledged": False,
        "choices": [
            {
                "household_id": home["id"],
                "handoff": False,
                "successor_membership_id": None,
                "delete_household_acknowledged": False,
            }
            for home in preview["households"]
        ],
    }


def remediate_missing(engine, document):
    from meal_planner_api.account_deletion_routes import Confirmation

    request = Confirmation.model_validate(
        {
            k: document[k]
            for k in ("request_id", "preview_token", "acknowledged", "choices")
        }
    )
    return deletion.confirm(
        CurrentIdentity("clerk", document["provider_subject"]),
        str(request.request_id),
        request.preview_token,
        [choice.model_dump(mode="json") for choice in request.choices],
        request.acknowledged,
        engine,
        missing_provider=True,
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "command",
        choices=[
            "retry",
            "reconcile",
            "disable-self-delete",
            "export-ledger",
            "replay-ledger",
            "review-missing",
            "remediate-missing",
        ],
    )
    parser.add_argument("--file")
    parser.add_argument("--offline", action="store_true")
    parser.add_argument("--output")
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    engine = get_engine()
    if args.command == "review-missing":
        if not args.file or not args.output:
            parser.error(
                "--file (private JSON with provider_subject) and --output (new review file) are required"
            )
        subject = json.loads(Path(args.file).read_text(encoding="utf-8"))[
            "provider_subject"
        ]
        review = prepare_missing(engine, subject)
        with Path(args.output).open("x", encoding="utf-8") as handle:
            json.dump(review, handle, default=str, indent=2)
        print(
            "Private review prepared. Set explicit household choices and acknowledgment; review expires in 15 minutes."
        )
    elif args.command == "remediate-missing":
        if not args.file or not args.apply:
            parser.error("--file (reviewed choices) and --apply are required")
        result = remediate_missing(
            engine, json.loads(Path(args.file).read_text(encoding="utf-8"))
        )
        print(json.dumps({"state": result["state"]}))
    elif args.command == "export-ledger":
        if not args.file:
            parser.error("--file is required")
        # x prevents accidentally replacing the only valid recovery ledger.
        with Path(args.file).open("x", encoding="utf-8") as handle:
            json.dump(export_ledger(engine), handle)
        print(
            "Protected deletion ledger exported. Store privately with the recovery key."
        )
    elif args.command == "replay-ledger":
        if not args.file or not args.offline:
            parser.error(
                "--file and --offline are required; stop API/widget traffic first"
            )
        print(
            json.dumps(
                replay_ledger(
                    engine, json.loads(Path(args.file).read_text(encoding="utf-8"))
                )
            )
        )
    elif args.command == "retry":
        print(json.dumps(deletion.run_pending(engine)))
    else:
        result = reconcile(engine, disable_bypass=args.command == "disable-self-delete")
        print(json.dumps(result))
        if result["missing_provider_users"] or result["unavailable"]:
            raise SystemExit(1)


if __name__ == "__main__":
    main()
