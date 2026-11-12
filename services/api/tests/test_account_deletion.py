"""Real PostgreSQL erasure/recovery tests; never accept a family/dev database."""

import importlib.util
import json
import os
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import alembic.op
import httpx
import pytest
from clerk_backend_api.models.clerkerror import ClerkError
from clerk_backend_api.models.clerkerrors import ClerkErrors, ClerkErrorsData
from fastapi import FastAPI, HTTPException
from history_fixture import make_authority
from httpx2 import ASGITransport, AsyncClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

from meal_planner_api import account_deletion as deletion
from meal_planner_api import account_deletion_ops as ops
from meal_planner_api import deletion_history as history
from meal_planner_api import meal_planning, onboarding
from meal_planner_api.account_deletion_routes import AccountCORSMiddleware
from meal_planner_api.auth import CurrentIdentity


@pytest.fixture
def world(monkeypatch):
    url = make_url(os.environ["DATABASE_URL"])
    if (
        url.drivername != "postgresql+psycopg"
        or url.database != "meal_planner_disposable_test"
    ):
        pytest.fail("Account deletion tests require only meal_planner_disposable_test.")
    engine = create_engine(url, pool_size=8)
    with engine.connect() as c:
        assert (
            c.execute(text("SELECT current_database()")).scalar_one()
            == "meal_planner_disposable_test"
        )
    monkeypatch.setenv("ACCOUNT_DELETION_SECRET", "test-only-" + str(uuid4()))
    provider = SimpleNamespace(
        users=SimpleNamespace(
            get=Mock(return_value=SimpleNamespace(two_factor_enabled=False)),
            delete=Mock(return_value=None),
        )
    )
    monkeypatch.setattr(deletion, "get_clerk_client", lambda: provider)
    monkeypatch.setattr(deletion, "get_engine", lambda: engine)
    authority = make_authority(engine)
    monkeypatch.setattr(history, "backend", lambda engine=None: authority)
    people, homes = [], []

    def person(label="person"):
        identity = CurrentIdentity("test", str(uuid4()), "test-session", (0, -1))
        user_id = str(uuid4())
        email = f"{user_id}@example.test"
        with engine.begin() as c:
            c.execute(
                text(
                    "INSERT INTO users(id,identity_provider,identity_subject,normalized_email,display_name) VALUES(:id,'test',:subject,:email,:name)"
                ),
                {
                    "id": user_id,
                    "subject": identity.subject,
                    "email": email,
                    "name": label,
                },
            )
        people.append((user_id, identity))
        return user_id, identity, email

    def household(actor, other=None):
        home = str(uuid4())
        with engine.begin() as c:
            c.execute(
                text(
                    "INSERT INTO households(id,name,time_zone,created_by_user_id) VALUES(:home,'Test home','America/Phoenix',:actor)"
                ),
                {"home": home, "actor": actor},
            )
            owner = str(uuid4())
            c.execute(
                text(
                    "INSERT INTO household_members(id,household_id,user_id,role) VALUES(:id,:home,:actor,'owner')"
                ),
                {"id": owner, "home": home, "actor": actor},
            )
            member = None
            if other:
                member = str(uuid4())
                c.execute(
                    text(
                        "INSERT INTO household_members(id,household_id,user_id,role) VALUES(:id,:home,:actor,'member')"
                    ),
                    {"id": member, "home": home, "actor": other},
                )
            c.execute(
                text("INSERT INTO shopping_lists(household_id) VALUES(:home)"),
                {"home": home},
            )
            # Mirror normal household creation, including the restrictive seed ledger.
            onboarding._seed_household_catalog_categories(c, home)
        homes.append(home)
        return home, owner, member

    state = SimpleNamespace(
        engine=engine,
        person=person,
        household=household,
        provider=provider,
        authority=authority,
    )
    try:
        yield state
    finally:
        with engine.begin() as c:
            for home in homes:
                if c.execute(
                    text("SELECT 1 FROM households WHERE id=:home"), {"home": home}
                ).scalar_one_or_none():
                    deletion._purge_home(c, home)
            for actor, identity in people:
                c.execute(text("DELETE FROM users WHERE id=:actor"), {"actor": actor})
                c.execute(
                    text("""DELETE FROM account_deletion_publications
                    WHERE deletion_id IN (SELECT id FROM account_deletions WHERE subject_digest=:digest)"""),
                    {"digest": deletion.subject_digest(identity)},
                )
                c.execute(
                    text("DELETE FROM account_deletions WHERE subject_digest=:digest"),
                    {"digest": deletion.subject_digest(identity)},
                )
        engine.dispose()


def review(world, identity, *, handoff=False, successor=None):
    preview = deletion.preview(identity, world.engine)
    choices = [
        {
            "household_id": home["id"],
            "handoff": handoff,
            "successor_membership_id": successor
            if home["requires_successor"]
            else None,
            "delete_household_acknowledged": home["delete_household"],
        }
        for home in preview["households"]
    ]
    return preview, choices


def confirm(world, identity, preview, choices):
    return deletion.confirm(
        identity,
        preview["request_id"],
        preview["preview_token"],
        choices,
        True,
        world.engine,
    )


def recipe(c, home, actor, food, name):
    rid = str(uuid4())
    c.execute(
        text(
            "INSERT INTO household_recipes(id,household_id,created_by_user_id,create_request_id,name,normalized_name) VALUES(:id,:home,:actor,:request,:name,lower(:name))"
        ),
        {
            "id": rid,
            "home": home,
            "actor": actor,
            "request": str(uuid4()),
            "name": name,
        },
    )
    c.execute(
        text(
            "INSERT INTO household_recipe_ingredients(household_id,recipe_id,catalog_item_id,position,amount) VALUES(:home,:recipe,:food,0,1)"
        ),
        {"home": home, "recipe": rid, "food": food},
    )
    return rid


def food(c, home, actor, name):
    return c.execute(
        text(
            "INSERT INTO catalog_items(household_id,created_by_user_id,item_type,name,normalized_name) VALUES(:home,:actor,'food',:name,lower(:name)) RETURNING id::text"
        ),
        {"home": home, "actor": actor, "name": name},
    ).scalar_one()


@pytest.mark.parametrize("handoff", [False, True])
def test_removal_or_explicit_handoff_transfers_owner_and_revokes_all_access(
    world, handoff
):
    actor, identity, email = world.person("Deleting owner")
    other, _, _ = world.person("Successor")
    home, owner_member, successor = world.household(actor, other)
    with world.engine.begin() as c:
        own_food = food(c, home, actor, "Butter")
        other_food = food(c, home, other, "Bread")
        own_recipe = recipe(c, home, actor, other_food, "Owner recipe")
        survivor = recipe(c, home, other, own_food, "Surviving recipe")
        c.execute(
            text(
                "INSERT INTO household_meal_plan_entries(household_id,created_by_user_id,planned_for,meal_slot,recipe_id) VALUES(:home,:actor,'2026-11-04','dinner',:recipe),(:home,:actor,'2026-11-05','dinner',:survivor)"
            ),
            {"home": home, "actor": other, "recipe": own_recipe, "survivor": survivor},
        )
        checked = c.execute(
            text(
                "INSERT INTO shopping_list_items(household_id,shopping_list_id,name,catalog_item_id,created_by_user_id,is_checked,checked_at,checked_by_user_id) SELECT :home,id,'Bread',:food,:other,true,CURRENT_TIMESTAMP,:actor FROM shopping_lists WHERE household_id=:home RETURNING id::text"
            ),
            {"home": home, "food": other_food, "other": other, "actor": actor},
        ).scalar_one()
        c.execute(
            text(
                "INSERT INTO household_invitations(household_id,created_by_user_id,normalized_email,token_digest,expires_at) VALUES(:home,:other,:email,:digest,CURRENT_TIMESTAMP+INTERVAL '1 day'),(:home,:actor,'invitee@example.test',:digest2,CURRENT_TIMESTAMP+INTERVAL '1 day')"
            ),
            {
                "home": home,
                "actor": actor,
                "other": other,
                "email": email,
                "digest": str(uuid4()),
                "digest2": str(uuid4()),
            },
        )
        c.execute(
            text(
                "INSERT INTO household_calendar_integrations(household_id,manager_membership_id,enabled,writer_digest,writer_id) VALUES(:home,:member,true,'credential',gen_random_uuid())"
            ),
            {"home": home, "member": owner_member},
        )
        c.execute(
            text(
                "INSERT INTO widget_devices(id,household_id,user_id,membership_id,generation,secret_digest,permissions_revision,registered_role,week_start,expires_at) VALUES(gen_random_uuid(),:home,:actor,:member,gen_random_uuid(),:secret,1,'owner',1,CURRENT_TIMESTAMP+INTERVAL '1 day')"
            ),
            {"home": home, "actor": actor, "member": owner_member, "secret": "a" * 64},
        )
    preview, choices = review(world, identity, handoff=handoff, successor=successor)
    assert preview["households"][0]["affected_recipes"] == 1
    assert confirm(world, identity, preview, choices)["state"] == "completed"
    assert confirm(world, identity, preview, choices)["state"] == "completed"
    assert world.provider.users.delete.call_count == 1
    with world.engine.begin() as c:
        assert (
            c.execute(
                text("SELECT count(*) FROM users WHERE id=:id"), {"id": actor}
            ).scalar_one()
            == 0
        )
        assert (
            c.execute(
                text("SELECT role FROM household_members WHERE id=:id"),
                {"id": successor},
            ).scalar_one()
            == "owner"
        )
        assert (
            c.execute(
                text("SELECT count(*) FROM widget_devices WHERE user_id=:id"),
                {"id": actor},
            ).scalar_one()
            == 0
        )
        check = (
            c.execute(
                text(
                    "SELECT is_checked,checked_at,checked_by_user_id FROM shopping_list_items WHERE id=:id"
                ),
                {"id": checked},
            )
            .mappings()
            .one()
        )
        assert (
            check["is_checked"]
            and check["checked_at"]
            and check["checked_by_user_id"] is None
        )
        cal = (
            c.execute(
                text(
                    "SELECT * FROM household_calendar_integrations WHERE household_id=:id"
                ),
                {"id": home},
            )
            .mappings()
            .one()
        )
        assert (
            str(cal["manager_membership_id"]) == successor
            and not cal["enabled"]
            and cal["writer_digest"] is None
        )
        assert not c.execute(
            text("SELECT 1 FROM household_invitations WHERE normalized_email=:email"),
            {"email": email},
        ).scalar_one_or_none()
        assert (
            c.execute(
                text(
                    "SELECT status FROM household_invitations WHERE household_id=:home AND normalized_email='invitee@example.test'"
                ),
                {"home": home},
            ).scalar_one()
            == "revoked"
        )
        assert c.execute(
            text("SELECT needs_review FROM household_recipes WHERE id=:id"),
            {"id": survivor},
        ).scalar_one() is (not handoff)
        assert c.execute(
            text("SELECT count(*) FROM household_recipes WHERE id=:id"),
            {"id": own_recipe},
        ).scalar_one() == int(handoff)
        if handoff:
            assert (
                c.execute(
                    text(
                        "SELECT created_by_user_id FROM household_recipes WHERE id=:id"
                    ),
                    {"id": own_recipe},
                ).scalar_one()
                is None
            )
        else:
            with pytest.raises(HTTPException) as error:
                meal_planning._review_snapshot(
                    c, home, __import__("datetime").date(2026, 11, 4)
                )
            assert error.value.detail["code"] == "RECIPE_NEEDS_REVIEW"
            assert error.value.detail["recipe_names"] == ["Surviving recipe"]
            with pytest.raises(HTTPException):
                meal_planning._validate_recipe(c, home, survivor)
    with pytest.raises(HTTPException) as denied:
        onboarding.resolve_current_user(identity, world.engine)
    assert denied.value.detail["code"] == "ACCOUNT_DELETED"
    assert set(deletion.status(preview["status_receipt"], engine=world.engine)) == {
        "state",
        "created_at",
        "completed_at",
    }


def test_sole_member_purges_archived_content_and_same_email_new_subject_has_no_access(
    world, monkeypatch
):
    actor, identity, email = world.person()
    home, _, _ = world.household(actor)
    with world.engine.begin() as c:
        item = food(c, home, actor, "Archived")
        rid = recipe(c, home, actor, item, "Archived recipe")
        c.execute(
            text(
                "UPDATE household_recipes SET archived_at=CURRENT_TIMESTAMP WHERE id=:id"
            ),
            {"id": rid},
        )
    with world.engine.connect() as c:
        assert (
            c.execute(
                text(
                    "SELECT count(*) FROM catalog_household_seed_sets WHERE household_id=:id"
                ),
                {"id": home},
            ).scalar_one()
            == 1
        )
    preview, choices = review(world, identity)
    assert preview["households"][0]["delete_household"]
    assert confirm(world, identity, preview, choices)["state"] == "completed"
    with world.engine.connect() as c:
        assert (
            c.execute(
                text("SELECT count(*) FROM households WHERE id=:id"), {"id": home}
            ).scalar_one()
            == 0
        )
        assert (
            c.execute(
                text(
                    "SELECT count(*) FROM catalog_household_seed_sets WHERE household_id=:id"
                ),
                {"id": home},
            ).scalar_one()
            == 0
        )
    monkeypatch.setattr(
        onboarding, "_profile_for", lambda _: (email, "New Person", None)
    )
    new_identity = replace(identity, subject=str(uuid4()))
    fresh = onboarding.resolve_current_user(new_identity, world.engine)
    assert fresh.id != actor
    with world.engine.begin() as c:
        assert (
            c.execute(
                text("SELECT count(*) FROM household_members WHERE user_id=:id"),
                {"id": fresh.id},
            ).scalar_one()
            == 0
        )
        c.execute(text("DELETE FROM users WHERE id=:id"), {"id": fresh.id})


def test_preview_rechecks_changes_and_invalid_successors_before_irreversible_work(
    world,
):
    actor, identity, _ = world.person()
    other, _, _ = world.person()
    home, _, successor = world.household(actor, other)
    preview, choices = review(world, identity, successor=str(uuid4()))
    with pytest.raises(HTTPException) as invalid:
        confirm(world, identity, preview, choices)
    assert invalid.value.detail["code"] == "ACCOUNT_DELETION_SUCCESSOR_REQUIRED"
    choices[0]["successor_membership_id"] = successor
    with world.engine.begin() as c:
        c.execute(
            text("UPDATE households SET name='Changed home' WHERE id=:id"), {"id": home}
        )
    with pytest.raises(HTTPException) as stale:
        confirm(world, identity, preview, choices)
    assert stale.value.detail["code"] == "ACCOUNT_DELETION_REVIEW_CHANGED"
    assert world.provider.users.delete.call_count == 0


@pytest.mark.parametrize(
    "ages,second", [(None, False), ((11, -1), False), ((0, -1), True), ((0, 11), True)]
)
def test_server_requires_recent_strongest_verification(world, ages, second):
    _, identity, _ = world.person()
    preview, choices = review(world, identity)
    world.provider.users.get.return_value.two_factor_enabled = second
    with pytest.raises(HTTPException) as error:
        confirm(
            world, replace(identity, factor_verification_age=ages), preview, choices
        )
    assert error.value.detail["code"] == "ACCOUNT_REVERIFICATION_REQUIRED"
    assert world.provider.users.delete.call_count == 0


def missing_user():
    return ClerkErrors(
        ClerkErrorsData(
            errors=[
                ClerkError(
                    code="resource_not_found",
                    message="not found",
                    long_message="not found",
                )
            ]
        ),
        httpx.Response(
            404, request=httpx.Request("DELETE", "https://api.clerk.test/users/test")
        ),
    )


def test_provider_timeout_restart_and_verified_404_complete_without_reactivating_account(
    world,
):
    actor, identity, _ = world.person()
    world.household(actor)
    world.provider.users.delete.side_effect = TimeoutError()
    preview, choices = review(world, identity)
    assert confirm(world, identity, preview, choices)["state"] == "pending"
    with world.engine.begin() as c:
        row = (
            c.execute(
                text("SELECT * FROM account_deletions WHERE id=:id"),
                {"id": preview["request_id"]},
            )
            .mappings()
            .one()
        )
        assert (
            row["provider_subject"] == identity.subject
            and row["last_error"] == "provider_unavailable"
        )
        assert not c.execute(
            text("SELECT 1 FROM users WHERE id=:id"), {"id": actor}
        ).scalar_one_or_none()
        c.execute(
            text(
                "UPDATE account_deletions SET next_attempt_at=CURRENT_TIMESTAMP WHERE id=:id"
            ),
            {"id": preview["request_id"]},
        )
    world.provider.users.delete.side_effect = missing_user()
    assert deletion.run_pending(world.engine)["attempted"] == 1
    assert (
        deletion.status(preview["status_receipt"], engine=world.engine)["state"]
        == "completed"
    )
    with world.engine.connect() as c:
        assert (
            c.execute(
                text("SELECT provider_subject FROM account_deletions WHERE id=:id"),
                {"id": preview["request_id"]},
            ).scalar_one()
            is None
        )


def test_concurrent_confirmations_are_one_deletion_and_one_provider_call(world):
    _, identity, _ = world.person()
    preview, choices = review(world, identity)
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(
            pool.map(lambda _: confirm(world, identity, preview, choices), range(2))
        )
    assert all(r["state"] in {"pending", "completed"} for r in results)
    assert world.provider.users.delete.call_count == 1


def test_restore_ledger_reapplies_original_decisions_and_rejects_tampering(world):
    actor, identity, email = world.person()
    other, _, _ = world.person()
    home, owner, successor = world.household(actor, other)
    preview, choices = review(world, identity, handoff=True, successor=successor)
    confirm(world, identity, preview, choices)
    ledger = ops.export_ledger(world.engine)
    assert email not in json.dumps(ledger) and identity.subject not in json.dumps(
        ledger
    )
    with world.engine.begin() as c:
        c.execute(
            text("DELETE FROM account_deletion_publications WHERE deletion_id=:id"),
            {"id": preview["request_id"]},
        )
        c.execute(
            text("DELETE FROM account_deletions WHERE id=:id"),
            {"id": preview["request_id"]},
        )
        c.execute(
            text(
                "INSERT INTO users(id,identity_provider,identity_subject,normalized_email,display_name) VALUES(:id,'test',:subject,:email,'Restored')"
            ),
            {"id": actor, "subject": identity.subject, "email": email},
        )
        c.execute(
            text(
                "INSERT INTO household_members(id,household_id,user_id,role) VALUES(:id,:home,:actor,'owner')"
            ),
            {"id": owner, "home": home, "actor": actor},
        )
        c.execute(
            text("UPDATE household_members SET role='member' WHERE id=:id"),
            {"id": successor},
        )
    with pytest.raises(ValueError):
        ops.replay_ledger(world.engine, {**ledger, "signature": "0" * 64})
    assert ops.replay_ledger(world.engine, ledger)["reapplied"] == 1
    assert ops.replay_ledger(world.engine, ledger)["reapplied"] == 0
    with world.engine.begin() as c, pytest.raises(HTTPException):
        deletion.assert_not_deleted(c, identity)


@pytest.mark.anyio
async def test_cors_is_exact_and_only_account_routes(monkeypatch):
    monkeypatch.setenv("ACCOUNT_WEB_ORIGINS", "https://site.example.test")
    app = FastAPI()
    app.add_middleware(AccountCORSMiddleware)

    @app.get("/v1/account/test")
    def account():
        return {"ok": True}

    @app.get("/v1/other")
    def other():
        return {"ok": True}

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        good = await client.get(
            "/v1/account/test", headers={"Origin": "https://site.example.test"}
        )
        bad = await client.get(
            "/v1/account/test", headers={"Origin": "https://evil.example.test"}
        )
        ordinary = await client.get(
            "/v1/other", headers={"Origin": "https://site.example.test"}
        )
    assert good.headers["access-control-allow-origin"] == "https://site.example.test"
    assert good.headers["cache-control"] == "no-store"
    assert (
        "access-control-allow-origin" not in bad.headers
        and "access-control-allow-origin" not in ordinary.headers
    )


def test_downgrade_refuses_erased_accounts(world, monkeypatch):
    _, identity, _ = world.person()
    preview, choices = review(world, identity)
    confirm(world, identity, preview, choices)
    spec = importlib.util.spec_from_file_location(
        "deletion_revision",
        Path(__file__).resolve().parents[3]
        / "db/migrations/versions/account_deletion.py",
    )
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    with world.engine.connect() as c:
        monkeypatch.setattr(alembic.op, "get_bind", lambda: c)
        with pytest.raises(RuntimeError, match="downgrade"):
            migration.downgrade()


def test_receipt_authority_expiry_and_retry_lease(world):
    _, identity, _ = world.person()
    world.provider.users.delete.side_effect = TimeoutError()
    preview, choices = review(world, identity)
    confirm(world, identity, preview, choices)
    with pytest.raises(HTTPException) as invalid:
        deletion.status("0" * 64, engine=world.engine)
    assert invalid.value.status_code == 404
    with world.engine.begin() as c:
        c.execute(
            text(
                "UPDATE account_deletions SET lease_until=CURRENT_TIMESTAMP+INTERVAL '2 minutes' WHERE id=:id"
            ),
            {"id": preview["request_id"]},
        )
    deletion.process_job(preview["request_id"], engine=world.engine)
    assert world.provider.users.delete.call_count == 1
    with world.engine.begin() as c:
        c.execute(
            text(
                "UPDATE account_deletions SET created_at=CURRENT_TIMESTAMP-INTERVAL '31 days',lease_until=NULL WHERE id=:id"
            ),
            {"id": preview["request_id"]},
        )
    with pytest.raises(HTTPException) as expired:
        deletion.status(preview["status_receipt"], engine=world.engine)
    assert expired.value.status_code == 404
    assert deletion.run_pending(world.engine)["overdue"] == 1


def test_former_household_does_not_disclose_remaining_members_or_names(world):
    actor, identity, _ = world.person()
    other, _, _ = world.person("Private member name")
    home, owner, successor = world.household(actor, other)
    with world.engine.begin() as c:
        c.execute(
            text("UPDATE household_members SET role='owner' WHERE id=:id"),
            {"id": successor},
        )
        c.execute(
            text(
                "UPDATE household_members SET removed_at=CURRENT_TIMESTAMP WHERE id=:id"
            ),
            {"id": owner},
        )
    preview, choices = review(world, identity)
    item = preview["households"][0]
    assert (
        item["name"] == "Former household"
        and item["successors"] == []
        and not item["is_active_member"]
    )
    assert not item["delete_household"]
    confirm(world, identity, preview, choices)
    with world.engine.connect() as c:
        assert (
            c.execute(
                text("SELECT 1 FROM households WHERE id=:id"), {"id": home}
            ).scalar_one()
            == 1
        )


def test_confirmation_rate_limit_counts_rejected_requests(world):
    _, identity, _ = world.person()
    preview, choices = review(world, identity)
    for _ in range(5):
        with pytest.raises(HTTPException) as error:
            deletion.confirm(
                identity,
                preview["request_id"],
                preview["preview_token"],
                choices,
                False,
                world.engine,
            )
        assert error.value.status_code == 400
    with pytest.raises(HTTPException) as limited:
        deletion.confirm(
            identity,
            preview["request_id"],
            preview["preview_token"],
            choices,
            False,
            world.engine,
        )
    assert limited.value.status_code == 429


def test_stale_actor_cannot_create_or_join_after_erasure(world):
    actor, identity, email = world.person()
    preview, choices = review(world, identity)
    confirm(world, identity, preview, choices)
    user = onboarding.CurrentUser(actor, email, "Deleted")
    with pytest.raises(HTTPException) as error:
        onboarding.create_household(
            user, "Late household", "America/Phoenix", world.engine
        )
    assert error.value.detail["code"] == "ACCOUNT_DELETED"
    with world.engine.connect() as c:
        assert (
            c.execute(
                text("SELECT count(*) FROM households WHERE created_by_user_id=:id"),
                {"id": actor},
            ).scalar_one()
            == 0
        )


def test_populated_additive_migration_preserves_content_and_allows_erased_authors(
    world,
):
    from alembic.migration import MigrationContext
    from alembic.operations import Operations

    actor, _, _ = world.person()
    home, _, _ = world.household(actor)
    spec = importlib.util.spec_from_file_location(
        "populated_deletion_revision",
        Path(__file__).resolve().parents[3]
        / "db/migrations/versions/account_deletion.py",
    )
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    with world.engine.connect() as c:
        transaction = c.begin()
        try:
            migration.op = Operations(MigrationContext.configure(c))
            # This historical migration test deliberately recreates its old schema.
            c.execute(text("DROP TABLE account_deletion_publications"))
            migration.downgrade()
            item = food(c, home, actor, "Existing ingredient")
            rid = recipe(c, home, actor, item, "Existing recipe")
            before = dict(
                c.execute(
                    text("SELECT * FROM household_recipes WHERE id=:id"), {"id": rid}
                )
                .mappings()
                .one()
            )
            migration.upgrade()
            after = dict(
                c.execute(
                    text("SELECT * FROM household_recipes WHERE id=:id"), {"id": rid}
                )
                .mappings()
                .one()
            )
            assert (
                all(after[key] == value for key, value in before.items())
                and after["needs_review"] is False
            )
            c.execute(
                text("DELETE FROM household_members WHERE user_id=:id"), {"id": actor}
            )
            c.execute(text("DELETE FROM users WHERE id=:id"), {"id": actor})
            assert (
                c.execute(
                    text(
                        "SELECT created_by_user_id FROM household_recipes WHERE id=:id"
                    ),
                    {"id": rid},
                ).scalar_one()
                is None
            )
        finally:
            transaction.rollback()


def test_provisioning_waits_for_deletion_and_cannot_resurrect_a_user(
    world, monkeypatch
):
    from threading import Event

    from sqlalchemy import event
    from test_household_management_integration import wait_for_lock_wait

    _, identity, _ = world.person()
    preview, choices = review(world, identity)
    locked = Event()
    release = Event()

    def hold(_c, _cursor, statement, _parameters, _context, _many):
        if "INSERT INTO account_deletions(" in statement:
            locked.set()
            assert release.wait(15), "Test did not release the deletion transaction"

    event.listen(world.engine, "before_cursor_execute", hold)
    name = "account-delete-provision-" + str(uuid4())
    other_engine = create_engine(
        world.engine.url, connect_args={"application_name": name}
    )
    profile = Mock(return_value=("unused@example.test", "Unused", None))
    monkeypatch.setattr(onboarding, "_profile_for", profile)
    try:
        with ThreadPoolExecutor(max_workers=2) as pool:
            deleting = pool.submit(confirm, world, identity, preview, choices)
            assert locked.wait(10)
            provisioning = pool.submit(
                onboarding.resolve_current_user, identity, other_engine
            )
            try:
                wait_for_lock_wait(world.engine, name)
            finally:
                release.set()
            assert deleting.result()["state"] == "completed"
            with pytest.raises(HTTPException) as error:
                provisioning.result()
            assert error.value.detail["code"] == "ACCOUNT_DELETED"
            profile.assert_not_called()
    finally:
        release.set()
        event.remove(world.engine, "before_cursor_execute", hold)
        other_engine.dispose()


def test_an_invitation_recipient_cannot_purge_an_abandoned_household(world):
    creator, _, _ = world.person()
    _, identity, email = world.person()
    home, owner, _ = world.household(creator)
    with world.engine.begin() as c:
        c.execute(
            text(
                "UPDATE household_members SET removed_at=CURRENT_TIMESTAMP WHERE id=:id"
            ),
            {"id": owner},
        )
        c.execute(
            text(
                "INSERT INTO household_invitations(household_id,created_by_user_id,normalized_email,token_digest,expires_at) VALUES(:home,:creator,:email,:digest,CURRENT_TIMESTAMP+INTERVAL '1 day')"
            ),
            {"home": home, "creator": creator, "email": email, "digest": str(uuid4())},
        )
    preview, choices = review(world, identity)
    assert not preview["households"][0]["delete_household"]
    confirm(world, identity, preview, choices)
    with world.engine.connect() as c:
        assert (
            c.execute(
                text("SELECT 1 FROM households WHERE id=:id"), {"id": home}
            ).scalar_one()
            == 1
        )


@pytest.mark.parametrize(
    "status_code,structured,expected",
    [
        (404, False, "provider_rejected"),
        (429, True, "provider_rate_limit"),
        (503, True, "provider_unavailable"),
    ],
)
def test_provider_failures_never_claim_success_without_verified_absence(
    world, status_code, structured, expected
):
    from clerk_backend_api.models.sdkerror import SDKError

    _, identity, _ = world.person()
    preview, choices = review(world, identity)
    response = httpx.Response(
        status_code,
        request=httpx.Request("DELETE", "https://api.clerk.test/users/test"),
    )
    world.provider.users.delete.side_effect = (
        ClerkErrors(
            ClerkErrorsData(
                errors=[
                    ClerkError(
                        code="failure", message="failure", long_message="failure"
                    )
                ]
            ),
            response,
        )
        if structured
        else SDKError("failure", response)
    )
    assert confirm(world, identity, preview, choices)["state"] == "pending"
    with world.engine.connect() as c:
        assert (
            c.execute(
                text("SELECT last_error FROM account_deletions WHERE id=:id"),
                {"id": preview["request_id"]},
            ).scalar_one()
            == expected
        )
    assert world.provider.users.delete.call_args.kwargs["retries"] is None


def test_completed_receipts_remain_until_reviewed_recovery_retention(
    world,
):
    _, identity, _ = world.person()
    preview, choices = review(world, identity)
    confirm(world, identity, preview, choices)
    with world.engine.begin() as c:
        c.execute(
            text(
                "UPDATE account_deletions SET created_at=CURRENT_TIMESTAMP-INTERVAL '92 days',completed_at=CURRENT_TIMESTAMP-INTERVAL '91 days' WHERE id=:id"
            ),
            {"id": preview["request_id"]},
        )
    deletion.run_pending(world.engine)
    with world.engine.connect() as c:
        assert c.execute(
            text("SELECT 1 FROM account_deletions WHERE id=:id"),
            {"id": preview["request_id"]},
        ).scalar_one_or_none()


@pytest.mark.parametrize("configured", [False, True])
def test_clerk_self_delete_bypass_is_disabled_only_after_feature_configuration(
    monkeypatch, configured
):
    profile = SimpleNamespace(
        delete_self_enabled=True,
        primary_email_address_id="email",
        email_addresses=[
            SimpleNamespace(
                id="email",
                email_address="verified@example.test",
                verification=SimpleNamespace(status="verified"),
            )
        ],
        first_name="Person",
        last_name=None,
    )
    update = Mock()
    monkeypatch.setattr(
        onboarding,
        "get_clerk_client",
        lambda: SimpleNamespace(
            users=SimpleNamespace(get=lambda **_: profile, update=update)
        ),
    )
    if configured:
        monkeypatch.setenv(
            "ACCOUNT_DELETION_SECRET", "test-configuration-key-that-is-long-enough"
        )
    else:
        monkeypatch.delenv("ACCOUNT_DELETION_SECRET", raising=False)
    assert (
        onboarding._profile_for(CurrentIdentity("clerk", "test-user"))[0]
        == "verified@example.test"
    )
    assert update.call_count == int(configured)
    if configured:
        assert update.call_args.kwargs["delete_self_enabled"] is False


def test_operator_missing_identity_remediation_requires_verified_absence_and_explicit_choices(
    world,
):
    actor, identity, _ = world.person()
    other, _, _ = world.person()
    _, _, successor = world.household(actor, other)
    with world.engine.begin() as c:
        c.execute(
            text("UPDATE users SET identity_provider='clerk' WHERE id=:id"),
            {"id": actor},
        )
    with pytest.raises(HTTPException) as active:
        ops.prepare_missing(world.engine, identity.subject)
    assert active.value.status_code == 403
    world.provider.users.get.side_effect = missing_user()
    world.provider.users.delete.side_effect = missing_user()
    document = ops.prepare_missing(world.engine, identity.subject)
    assert not document["acknowledged"] and not document["choices"][0]["handoff"]
    with pytest.raises(HTTPException) as unconfirmed:
        ops.remediate_missing(world.engine, document)
    assert unconfirmed.value.status_code == 400
    document["acknowledged"] = True
    document["choices"][0]["successor_membership_id"] = successor
    assert ops.remediate_missing(world.engine, document)["state"] == "completed"
    # Cleanup the test-only Clerk-provider receipt too; the fixture tracks original test subjects.
    with world.engine.begin() as c:
        c.execute(
            text("DELETE FROM account_deletion_publications WHERE deletion_id=:id"),
            {"id": document["request_id"]},
        )
        c.execute(
            text("DELETE FROM account_deletions WHERE id=:id"),
            {"id": document["request_id"]},
        )


def test_retry_worker_never_calls_provider_for_a_subject_outside_the_test_allowlist(
    world, monkeypatch
):
    _, identity, _ = world.person()
    preview, choices = review(world, identity)
    world.provider.users.delete.side_effect = TimeoutError()
    confirm(world, identity, preview, choices)
    world.provider.users.delete.reset_mock()
    monkeypatch.setenv("ACCOUNT_DELETION_TEST_SUBJECTS", "different-disposable-subject")
    monkeypatch.setenv("CLERK_SECRET_KEY", "sk_test_not_a_real_key")
    monkeypatch.setenv(
        "DATABASE_URL",
        "postgresql+psycopg://test:test@127.0.0.1:55438/meal_planner_account_deletion_trial",
    )
    deletion.process_job(preview["request_id"], engine=world.engine)
    world.provider.users.delete.assert_not_called()
    with world.engine.connect() as c:
        row = (
            c.execute(
                text("SELECT state,last_error FROM account_deletions WHERE id=:id"),
                {"id": preview["request_id"]},
            )
            .mappings()
            .one()
        )
        assert row["state"] == "pending" and row["last_error"] == "provider_rejected"


def test_household_purge_covers_all_restrictive_household_foreign_keys(world):
    with world.engine.connect() as c:
        references = set(
            c.execute(
                text("""
            SELECT conrelid::regclass::text FROM pg_constraint
            WHERE contype='f' AND confrelid='households'::regclass
                AND confdeltype IN ('a','r')
        """)
            ).scalars()
        )
    assert references <= set(deletion.HOME_TABLES), references - set(
        deletion.HOME_TABLES
    )


def test_restore_completed_receipt_advances_pending_and_does_not_regress(world):
    _, identity, _ = world.person()
    preview, choices = review(world, identity)
    world.provider.users.delete.side_effect = TimeoutError()
    assert confirm(world, identity, preview, choices)["state"] == "pending"
    old = ops.export_ledger(world.engine)
    world.provider.users.delete.side_effect = None
    deletion.process_job(preview["request_id"], engine=world.engine)
    latest = ops.export_ledger(world.engine)
    with world.engine.begin() as c:
        c.execute(
            text(
                "UPDATE account_deletions SET state='pending',provider_subject=:subject,completed_at=NULL WHERE id=:id"
            ),
            {"id": preview["request_id"], "subject": identity.subject},
        )
    assert ops.replay_ledger(world.engine, latest)["reapplied"] == 0
    assert ops.replay_ledger(world.engine, old)["reapplied"] == 0
    with world.engine.connect() as c:
        row = c.execute(
            text(
                "SELECT state,provider_subject,completed_at FROM account_deletions WHERE id=:id"
            ),
            {"id": preview["request_id"]},
        ).one()
        assert (
            row.state == "completed"
            and row.provider_subject is None
            and row.completed_at is not None
        )
    world.provider.users.delete.reset_mock()
    assert ops.replay_ledger(world.engine, latest)["reapplied"] == 0
    world.provider.users.delete.assert_not_called()


def test_restore_refuses_conflicting_receipt_decisions(world):
    _, identity, _ = world.person()
    preview, choices = review(world, identity)
    confirm(world, identity, preview, choices)
    ledger = ops.export_ledger(world.engine)
    with world.engine.begin() as c:
        c.execute(
            text("UPDATE account_deletions SET status_digest=:digest WHERE id=:id"),
            {"id": preview["request_id"], "digest": str(uuid4())},
        )
    with pytest.raises(ValueError, match="conflicts"):
        ops.replay_ledger(world.engine, ledger)


def test_recovery_outage_prevents_erasure_and_provider_cleanup(world):
    actor, identity, _ = world.person()
    home, _, _ = world.household(actor)
    preview, choices = review(world, identity)
    world.authority.store.fail_stage = "prepared"
    with pytest.raises(HTTPException) as blocked:
        confirm(world, identity, preview, choices)
    assert blocked.value.detail["code"] == "ACCOUNT_DELETION_RECOVERY_UNAVAILABLE"
    with world.engine.connect() as c:
        assert c.execute(
            text("SELECT 1 FROM users WHERE id=:id"), {"id": actor}
        ).scalar_one()
        assert c.execute(
            text("SELECT 1 FROM households WHERE id=:id"), {"id": home}
        ).scalar_one()
        assert not c.execute(
            text("SELECT 1 FROM account_deletions WHERE id=:id"),
            {"id": preview["request_id"]},
        ).scalar_one_or_none()
    assert world.provider.users.delete.call_count == 0


def test_lost_prepare_ack_keeps_account_then_reconciles_the_same_request(world):
    actor, identity, _ = world.person()
    preview, choices = review(world, identity)
    world.authority.store.lose_ack_stage = "prepared"
    with pytest.raises(HTTPException):
        confirm(world, identity, preview, choices)
    from meal_planner_api.recovery.artifacts import RecoveryError

    with pytest.raises(RecoveryError):
        world.authority.fence()
    with world.engine.connect() as c:
        assert c.execute(
            text("SELECT 1 FROM users WHERE id=:id"), {"id": actor}
        ).scalar_one()
    world.authority.store.lose_ack_stage = None
    assert confirm(world, identity, preview, choices)["state"] == "completed"
    assert world.provider.users.delete.call_count == 1
    assert len(world.authority.store.records) == 1


@pytest.mark.parametrize("stage", ["accepted", "completed"])
def test_post_commit_storage_failure_is_pending_and_retried(world, stage):
    actor, identity, _ = world.person()
    preview, choices = review(world, identity)
    world.authority.store.fail_stage = stage
    result = confirm(world, identity, preview, choices)
    assert result["state"] == "pending" and result["completed_at"] is None
    with world.engine.connect() as c:
        assert not c.execute(
            text("SELECT 1 FROM users WHERE id=:id"), {"id": actor}
        ).scalar_one_or_none()
    assert world.provider.users.delete.call_count == (0 if stage == "accepted" else 1)
    world.authority.store.fail_stage = None
    with world.engine.begin() as c:
        c.execute(
            text("""UPDATE account_deletion_publications
        SET next_attempt_at=CURRENT_TIMESTAMP WHERE deletion_id=:id"""),
            {"id": preview["request_id"]},
        )
    assert deletion.run_pending(world.engine)["attempted"] == 1
    assert (
        deletion.status(preview["status_receipt"], engine=world.engine)["state"]
        == "completed"
    )
    assert world.provider.users.delete.call_count == 1


def test_storage_unconfigured_has_no_permissive_local_fallback(world, monkeypatch):
    actor, identity, _ = world.person()
    preview, choices = review(world, identity)

    def unavailable(engine=None):
        raise RuntimeError("synthetic missing configuration")

    monkeypatch.setattr(history, "backend", unavailable)
    with pytest.raises(HTTPException) as blocked:
        confirm(world, identity, preview, choices)
    assert blocked.value.status_code == 503
    with world.engine.connect() as c:
        assert c.execute(
            text("SELECT 1 FROM users WHERE id=:id"), {"id": actor}
        ).scalar_one()
    assert world.provider.users.delete.call_count == 0


def test_erasure_rollback_keeps_cloud_operation_open_for_review(world, monkeypatch):
    actor, identity, _ = world.person()
    preview, choices = review(world, identity)
    from meal_planner_api.recovery.artifacts import RecoveryError

    def fail(*args, **kwargs):
        raise RuntimeError("synthetic SQL rollback")

    monkeypatch.setattr(deletion, "_erase_app_data", fail)
    with pytest.raises(RuntimeError):
        confirm(world, identity, preview, choices)
    with world.engine.connect() as c:
        assert c.execute(
            text("SELECT 1 FROM users WHERE id=:id"), {"id": actor}
        ).scalar_one()
    with pytest.raises(RecoveryError):
        world.authority.fence()
    assert world.provider.users.delete.call_count == 0


def test_missing_publication_migration_returns_unavailable_not_false_completion(world):
    _, identity, _ = world.person()
    preview, choices = review(world, identity)
    confirm(world, identity, preview, choices)
    with world.engine.connect() as c:
        transaction = c.begin()
        try:
            c.execute(text("DROP TABLE account_deletion_publications"))
            with pytest.raises(HTTPException) as unavailable:
                history.public_state(
                    c,
                    {
                        "id": preview["request_id"],
                        "state": "completed",
                        "created_at": None,
                        "completed_at": None,
                    },
                )
            assert unavailable.value.status_code == 503
        finally:
            transaction.rollback()
