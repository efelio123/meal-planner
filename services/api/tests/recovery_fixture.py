"""Synthetic-only fixture worker for the isolated PostgreSQL recovery tests."""

import json
import os
import sys
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4


def execute(doc):
    from alembic import command
    from alembic.config import Config
    from sqlalchemy import create_engine, text

    from meal_planner_api import account_deletion as deletion
    from meal_planner_api import onboarding
    from meal_planner_api.auth import CurrentIdentity

    os.environ["DATABASE_URL"] = (
        "postgresql+psycopg://postgres@127.0.0.1/meal_planner_recovery"
    )
    os.environ["ACCOUNT_DELETION_SECRET"] = doc["key"]
    engine = create_engine(os.environ["DATABASE_URL"], hide_parameters=True)
    try:
        with engine.connect() as c:
            marker = c.execute(
                text(
                    "SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database() AND datname='meal_planner_recovery'"
                )
            ).scalar_one()
            assert marker == doc["run"]
        if doc["task"] == "migrate":
            command.upgrade(Config("alembic.ini"), doc.get("revision", "head"))
            return {"migrated": True}
        if doc["task"] == "seed":
            ids = {
                "users": {
                    k: str(uuid4()) for k in ["handoff", "remove", "sole", "successor"]
                },
                "homes": {},
                "successors": {},
                "foods": {},
                "recipes": {},
                "dependents": {},
            }
            with engine.begin() as c:
                for kind, user in ids["users"].items():
                    c.execute(
                        text(
                            "INSERT INTO users(id,identity_provider,identity_subject,normalized_email,display_name) VALUES(:id,'test',:subject,:email,'Synthetic person')"
                        ),
                        {"id": user, "subject": user, "email": user + "@example.test"},
                    )
                for kind in ["handoff", "remove", "sole"]:
                    actor = ids["users"][kind]
                    home, owner = str(uuid4()), str(uuid4())
                    ids["homes"][kind] = home
                    c.execute(
                        text(
                            "INSERT INTO households(id,name,time_zone,created_by_user_id) VALUES(:home,'Synthetic home','America/Phoenix',:actor)"
                        ),
                        {"home": home, "actor": actor},
                    )
                    c.execute(
                        text(
                            "INSERT INTO household_members(id,household_id,user_id,role) VALUES(:id,:home,:actor,'owner')"
                        ),
                        {"id": owner, "home": home, "actor": actor},
                    )
                    if kind != "sole":
                        successor = str(uuid4())
                        ids["successors"][kind] = successor
                        c.execute(
                            text(
                                "INSERT INTO household_members(id,household_id,user_id,role) VALUES(:id,:home,:actor,'member')"
                            ),
                            {
                                "id": successor,
                                "home": home,
                                "actor": ids["users"]["successor"],
                            },
                        )
                    c.execute(
                        text("INSERT INTO shopping_lists(household_id) VALUES(:home)"),
                        {"home": home},
                    )
                    onboarding._seed_household_catalog_categories(c, home)
                    food = c.execute(
                        text(
                            "INSERT INTO catalog_items(household_id,created_by_user_id,item_type,name,normalized_name) VALUES(:home,:actor,'food','Synthetic food','synthetic food') RETURNING id::text"
                        ),
                        {"home": home, "actor": actor},
                    ).scalar_one()
                    ids["foods"][kind] = food
                    for dependent in [False, True] if kind != "sole" else [False]:
                        recipe, request = str(uuid4()), str(uuid4())
                        name = (
                            "Synthetic recipe"
                            if not dependent
                            else "Synthetic dependent"
                        )
                        c.execute(
                            text(
                                "INSERT INTO household_recipes(id,household_id,created_by_user_id,create_request_id,name,normalized_name) VALUES(:id,:home,:actor,:request,:name,lower(:name))"
                            ),
                            {
                                "id": recipe,
                                "home": home,
                                "actor": ids["users"]["successor"]
                                if dependent
                                else actor,
                                "request": request,
                                "name": name,
                            },
                        )
                        c.execute(
                            text(
                                "INSERT INTO household_recipe_ingredients(household_id,recipe_id,catalog_item_id,position,amount) VALUES(:home,:recipe,:food,0,1)"
                            ),
                            {"home": home, "recipe": recipe, "food": food},
                        )
                        ids["dependents" if dependent else "recipes"][kind] = recipe
                    c.execute(
                        text(
                            "INSERT INTO widget_devices(id,household_id,user_id,membership_id,generation,secret_digest,permissions_revision,registered_role,week_start,expires_at) VALUES(gen_random_uuid(),:home,:actor,:owner,gen_random_uuid(),:secret,1,'owner',1,CURRENT_TIMESTAMP+INTERVAL '1 day')"
                        ),
                        {
                            "home": home,
                            "actor": actor,
                            "owner": owner,
                            "secret": uuid4().hex + uuid4().hex,
                        },
                    )
            return ids
        provider = SimpleNamespace(
            users=SimpleNamespace(
                get=Mock(return_value=SimpleNamespace(two_factor_enabled=False)),
                delete=Mock(),
            )
        )
        deletion.get_clerk_client = lambda: provider
        if doc["task"] == "delete":
            from history_fixture import make_authority

            from meal_planner_api import deletion_history as history

            codec = None
            if doc.get("native_age"):
                from meal_planner_api.recovery.authority import AgeCodec

                codec = AgeCodec(doc["native_age"])
            authority = make_authority(
                engine, scope=doc.get("scope", "synthetic-history"), codec=codec
            )
            history.backend = lambda engine=None: authority
            if doc.get("pending"):
                provider.users.delete.side_effect = TimeoutError()
            kinds = doc.get("kinds", ["handoff", "remove", "sole"])
            for kind in kinds:
                user = doc["ids"]["users"][kind]
                identity = CurrentIdentity("test", user, "synthetic-session", (0, -1))
                preview = deletion.preview(identity, engine)
                choices = [
                    {
                        "household_id": h["id"],
                        "handoff": kind == "handoff",
                        "successor_membership_id": doc["ids"]["successors"].get(kind)
                        if h["requires_successor"]
                        else None,
                        "delete_household_acknowledged": h["delete_household"],
                    }
                    for h in preview["households"]
                ]
                deletion.confirm(
                    identity,
                    preview["request_id"],
                    preview["preview_token"],
                    choices,
                    True,
                    engine,
                )
            result = {"fixture_provider_calls": provider.users.delete.call_count}
            if doc.get("return_history"):
                import base64

                head, records = authority.store.view()
                result["head"] = head
                result["records"] = {
                    k: {
                        "header": v["header"],
                        "ciphertext": base64.b64encode(v["ciphertext"]).decode(),
                    }
                    for k, v in records.items()
                }
            return result
        if doc["task"] == "finish_pending":
            from history_fixture import make_authority

            from meal_planner_api import deletion_history as history

            authority = make_authority(engine)
            history.backend = lambda engine=None: authority
            with engine.connect() as c:
                rows = (
                    c.execute(text(history.ROW_SQL.split(" WHERE")[0])).mappings().all()
                )
            for row in rows:
                pending = {
                    **dict(row),
                    "state": "pending",
                    "completed_at": None,
                    "provider_subject": row["provider_subject"]
                    or "synthetic-completed",
                }
                authority.publish(pending, "prepared")
                authority.publish(pending, "accepted")
                if row["state"] == "completed":
                    authority.publish(dict(row), "completed")
            with engine.begin() as c:
                c.execute(
                    text(
                        "UPDATE account_deletions SET next_attempt_at=CURRENT_TIMESTAMP"
                    )
                )
            return deletion.run_pending(engine)
        raise AssertionError("Unknown synthetic fixture task")
    finally:
        engine.dispose()


if __name__ == "__main__":
    try:
        print(json.dumps(execute(json.load(sys.stdin))))
    except Exception:  # noqa: BLE001 - process boundary must never expose data-bearing tracebacks
        print("Synthetic fixture operation failed.", file=sys.stderr)
        raise SystemExit(1) from None
