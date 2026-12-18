from permission_fixtures import seed_full_member

"""Disposable-PostgreSQL coverage for household meal plans and shopping review."""

import os
from collections.abc import Generator
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from decimal import Decimal
from time import monotonic, sleep
from uuid import uuid4

import pytest
from fastapi import HTTPException
from httpx2 import ASGITransport, AsyncClient
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import IntegrityError

from meal_planner_api.household_management import delete_household
from meal_planner_api.main import app
from meal_planner_api.meal_planning import create_entry
from meal_planner_api.onboarding import CurrentUser, require_current_user
from meal_planner_api.shopping_lists import add_item

DISPOSABLE_TEST_DATABASE = "meal_planner_disposable_test"


@pytest.fixture
def meal_plan_engine() -> Generator[Engine]:
    configured = os.getenv("DATABASE_URL")
    if not configured:
        pytest.skip("DATABASE_URL is not configured; meal-plan PostgreSQL tests were not run.")
    parsed = make_url(configured)
    if parsed.drivername != "postgresql+psycopg" or parsed.database != DISPOSABLE_TEST_DATABASE:
        pytest.fail("Meal-plan tests require the explicitly named disposable PostgreSQL database.")
    engine = create_engine(parsed)
    try:
        with engine.connect() as connection:
            if connection.execute(text("SELECT current_database()")).scalar_one() != DISPOSABLE_TEST_DATABASE:
                pytest.fail("The connected database is not meal_planner_disposable_test.")
        yield engine
    finally:
        engine.dispose()


def _user(connection, label: str) -> str:
    return connection.execute(text("""
        INSERT INTO users (identity_provider, identity_subject, normalized_email, display_name)
        VALUES ('test', :subject, :email, 'Meal Plan Test') RETURNING id::text
    """), {"subject": str(uuid4()), "email": f"{label}-{uuid4()}@example.com"}).scalar_one()


def _household(connection, owner_id: str, name: str) -> str:
    household_id = connection.execute(text("""
        INSERT INTO households (name, time_zone, created_by_user_id)
        VALUES (:name, 'America/Phoenix', :owner) RETURNING id::text
    """), {"name": name, "owner": owner_id}).scalar_one()
    connection.execute(text("INSERT INTO household_members (household_id,user_id,role) VALUES (:household,:user,'owner')"), {"household": household_id, "user": owner_id})
    connection.execute(text("INSERT INTO shopping_lists (household_id) VALUES (:household)"), {"household": household_id})
    return household_id


def _food(connection, household_id: str, name: str) -> str:
    return connection.execute(text("""
        INSERT INTO catalog_items (household_id,item_type,name,normalized_name)
        VALUES (:household,'food',:name,lower(:name)) RETURNING id::text
    """), {"household": household_id, "name": name}).scalar_one()


def _recipe(connection, household_id: str, owner_id: str, ingredients: list[tuple[str, str | None, str | None, str | None]]) -> str:
    recipe_id = connection.execute(text("""
        INSERT INTO household_recipes (household_id,created_by_user_id,create_request_id,name,normalized_name)
        VALUES (:household,:owner,:request,:name,lower(:name)) RETURNING id::text
    """), {"household": household_id, "owner": owner_id, "request": str(uuid4()), "name": f"Recipe {uuid4()}"}).scalar_one()
    for position, (item_id, amount, unit_code, custom) in enumerate(ingredients):
        dimension = connection.execute(text("SELECT dimension FROM recipe_measurement_units WHERE code=:code"), {"code": unit_code}).scalar_one_or_none() if unit_code else None
        connection.execute(text("""
            INSERT INTO household_recipe_ingredients
                (household_id,recipe_id,catalog_item_id,position,amount,recipe_unit_code,recipe_unit_dimension,custom_unit_label)
            VALUES (:household,:recipe,:item,:position,:amount,:unit,:dimension,:custom)
        """), {"household": household_id, "recipe": recipe_id, "item": item_id, "position": position,
                "amount": amount, "unit": unit_code, "dimension": dimension, "custom": custom})
    return recipe_id


def _cleanup(engine: Engine, households: list[str], users: list[str]) -> None:
    with engine.begin() as connection:
        for household_id in households:
            connection.execute(text("DELETE FROM shopping_list_items WHERE household_id=:id"), {"id": household_id})
            connection.execute(text("DELETE FROM shopping_list_meal_plan_requests WHERE household_id=:id"), {"id": household_id})
            connection.execute(text("DELETE FROM household_meal_plan_entries WHERE household_id=:id"), {"id": household_id})
            connection.execute(text("DELETE FROM household_recipe_steps WHERE household_id=:id"), {"id": household_id})
            connection.execute(text("DELETE FROM household_recipe_ingredients WHERE household_id=:id"), {"id": household_id})
            connection.execute(text("DELETE FROM household_recipe_sections WHERE household_id=:id"), {"id": household_id})
            connection.execute(text("DELETE FROM household_recipes WHERE household_id=:id"), {"id": household_id})
            connection.execute(text("DELETE FROM catalog_items WHERE household_id=:id"), {"id": household_id})
            connection.execute(text("DELETE FROM household_members WHERE household_id=:id"), {"id": household_id})
            connection.execute(text("DELETE FROM shopping_lists WHERE household_id=:id"), {"id": household_id})
            connection.execute(text("DELETE FROM households WHERE id=:id"), {"id": household_id})
        for user_id in users:
            connection.execute(text("DELETE FROM users WHERE id=:id"), {"id": user_id})


def test_meal_plan_migration_has_household_scoped_keys_and_preserves_manual_shopping_rows(meal_plan_engine: Engine) -> None:
    with meal_plan_engine.connect() as connection:
        assert connection.execute(text("SELECT version_num FROM alembic_version")).scalar_one() == "family_store_sections"
        entry_constraints = set(connection.execute(text("""
            SELECT conname FROM pg_constraint WHERE conrelid='household_meal_plan_entries'::regclass
        """)).scalars())
        item_constraints = set(connection.execute(text("""
            SELECT conname FROM pg_constraint WHERE conrelid='shopping_list_items'::regclass
        """)).scalars())
        columns = set(connection.execute(text("""
            SELECT column_name FROM information_schema.columns WHERE table_name='shopping_list_items'
        """)).scalars())
    assert {"household_meal_plan_household_recipe_fk", "household_meal_plan_household_date_slot_unique"} <= entry_constraints
    assert {"shopping_list_items_household_list_fk", "shopping_list_items_household_catalog_fk", "shopping_list_items_meal_plan_request_fk", "shopping_list_items_catalog_item_unique"} <= item_constraints
    assert {"household_id", "catalog_item_id", "amount", "recipe_unit_code", "meal_plan_request_id", "shopping_unit_code", "shopping_store_id"} <= columns


async def _as(client: AsyncClient, user_id: str, method: str, path: str, **kwargs):
    app.dependency_overrides[require_current_user] = lambda: CurrentUser(user_id, "meal-plan@example.com", "Meal Plan Test")
    return await client.request(method, path, **kwargs)


@pytest.mark.anyio
async def test_plan_entries_are_household_scoped_unique_and_revision_checked(meal_plan_engine: Engine) -> None:
    with meal_plan_engine.begin() as connection:
        owner = _user(connection, "plan-owner")
        member = _user(connection, "plan-member")
        outsider = _user(connection, "plan-outsider")
        removed = _user(connection, "plan-removed")
        household = _household(connection, owner, "Meal plan household")
        other = _household(connection, outsider, "Other household")
        connection.execute(text("INSERT INTO household_members (household_id,user_id,role) VALUES (:household,:user,'member')"), {"household": household, "user": member})
        seed_full_member(connection, household, member)
        connection.execute(text("INSERT INTO household_members (household_id,user_id,role,removed_at) VALUES (:household,:user,'member',CURRENT_TIMESTAMP)"), {"household": household, "user": removed})
        item = _food(connection, household, "Beans")
        recipe = _recipe(connection, household, owner, [(item, "1", "cup", None)])
        other_item = _food(connection, other, "Other beans")
        other_recipe = _recipe(connection, other, outsider, [(other_item, "1", "cup", None)])

    app.dependency_overrides.clear()
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:
            week = await _as(client, owner, "GET", f"/v1/households/{household}/meal-plan")
            assert week.status_code == 200, week.text
            monday = week.json()["week_start"]
            assert week.json()["time_zone"] == "America/Phoenix"
            assert date.fromisoformat(monday).weekday() == 0
            assert date.fromisoformat(week.json()["week_end"]) - date.fromisoformat(monday) == timedelta(days=6)
            assert monday <= week.json()["local_today"] <= week.json()["week_end"]
            previous_week = await _as(client, owner, "GET", f"/v1/households/{household}/meal-plan?week_offset=-1")
            assert previous_week.status_code == 200
            assert date.fromisoformat(previous_week.json()["week_start"]) == date.fromisoformat(monday) - timedelta(days=7)
            assert previous_week.json()["week_offset"] == -1
            entry_path = f"/v1/households/{household}/meal-plan/entries"
            other_week = await _as(client, outsider, "GET", f"/v1/households/{other}/meal-plan")
            other_monday = other_week.json()["week_start"]
            other_entry = await _as(client, outsider, "POST", f"/v1/households/{other}/meal-plan/entries", json={"planned_for": other_monday, "meal_slot": "dinner", "recipe_id": other_recipe})
            assert other_entry.status_code == 201, other_entry.text
            created = await _as(client, owner, "POST", entry_path, json={"planned_for": monday, "meal_slot": "dinner", "recipe_id": recipe})
            assert created.status_code == 201, created.text
            entry = created.json()["entry"]
            assert entry["planned_for"] == monday and entry["edit_revision"] == 1

            member_create = await _as(client, member, "POST", entry_path, json={"planned_for": monday, "meal_slot": "breakfast", "recipe_id": recipe})
            assert member_create.status_code == 201, member_create.text
            invalid_day = await _as(client, owner, "POST", entry_path, json={"planned_for": "2026-02-30", "meal_slot": "lunch", "recipe_id": recipe})
            assert invalid_day.status_code == 422
            cross_household_recipe = await _as(client, owner, "POST", entry_path, json={"planned_for": monday, "meal_slot": "lunch", "recipe_id": other_recipe})
            assert cross_household_recipe.status_code == 404

            duplicate = await _as(client, owner, "POST", entry_path, json={"planned_for": monday, "meal_slot": "dinner", "recipe_id": recipe})
            assert duplicate.status_code == 409
            assert duplicate.json()["detail"]["code"] == "MEAL_PLAN_SLOT_OCCUPIED"

            patch_path = f"/v1/households/{household}/meal-plan/entries/{entry['id']}"
            updated = await _as(client, owner, "PATCH", patch_path, json={"planned_for": monday, "meal_slot": "lunch", "recipe_id": recipe, "expected_revision": 1})
            assert updated.status_code == 200 and updated.json()["entry"]["edit_revision"] == 2
            occupied_move = await _as(client, owner, "PATCH", patch_path, json={"planned_for": monday, "meal_slot": "breakfast", "recipe_id": recipe, "expected_revision": 2})
            assert occupied_move.status_code == 409 and occupied_move.json()["detail"]["code"] == "MEAL_PLAN_SLOT_OCCUPIED"
            stale = await _as(client, owner, "PATCH", patch_path, json={"planned_for": monday, "meal_slot": "breakfast", "recipe_id": recipe, "expected_revision": 1})
            assert stale.status_code == 409 and stale.json()["detail"]["code"] == "MEAL_PLAN_REVISION_CONFLICT"
            member_entry_id = member_create.json()["entry"]["id"]
            member_updated = await _as(client, member, "PATCH", f"/v1/households/{household}/meal-plan/entries/{member_entry_id}", json={"planned_for": (date.fromisoformat(monday) + timedelta(days=1)).isoformat(), "meal_slot": "lunch", "recipe_id": recipe, "expected_revision": 1})
            assert member_updated.status_code == 200 and member_updated.json()["entry"]["edit_revision"] == 2
            member_path = f"/v1/households/{household}/meal-plan/entries/{member_entry_id}?expected_revision=2"
            assert (await _as(client, member, "DELETE", member_path)).status_code == 204
            outsider_read = await _as(client, outsider, "GET", f"/v1/households/{household}/meal-plan")
            outsider_write = await _as(client, outsider, "POST", f"/v1/households/{household}/meal-plan/entries", json={"planned_for": monday, "meal_slot": "breakfast", "recipe_id": recipe})
            removed_write = await _as(client, removed, "POST", entry_path, json={"planned_for": monday, "meal_slot": "breakfast", "recipe_id": recipe})
            removed_read = await _as(client, removed, "GET", f"/v1/households/{household}/meal-plan")
            cross_household_update = await _as(client, owner, "PATCH", f"/v1/households/{household}/meal-plan/entries/{other_entry.json()['entry']['id']}", json={"planned_for": monday, "meal_slot": "lunch", "recipe_id": recipe, "expected_revision": 1})
            cross_household_delete = await _as(client, owner, "DELETE", f"/v1/households/{household}/meal-plan/entries/{other_entry.json()['entry']['id']}?expected_revision=1")
            assert outsider_read.status_code == outsider_write.status_code == removed_read.status_code == removed_write.status_code == 404
            assert cross_household_update.status_code == cross_household_delete.status_code == 404
            other_after_denials = await _as(client, outsider, "GET", f"/v1/households/{other}/meal-plan")
            assert other_after_denials.json()["entries"][0]["id"] == other_entry.json()["entry"]["id"]
            assert other_after_denials.json()["entries"][0]["edit_revision"] == 1
            stale_delete = await _as(client, owner, "DELETE", f"/v1/households/{household}/meal-plan/entries/{entry['id']}?expected_revision=1")
            assert stale_delete.status_code == 409
            assert stale_delete.json()["detail"]["code"] == "MEAL_PLAN_REVISION_CONFLICT"
            another_occurrence = await _as(client, owner, "POST", entry_path, json={
                "planned_for": (date.fromisoformat(monday) + timedelta(days=2)).isoformat(),
                "meal_slot": "dinner", "recipe_id": recipe,
            })
            assert another_occurrence.status_code == 201
            deleted = await _as(client, owner, "DELETE", f"/v1/households/{household}/meal-plan/entries/{entry['id']}?expected_revision=2")
            assert deleted.status_code == 204
            listed = await _as(client, owner, "GET", f"/v1/households/{household}/meal-plan")
            assert [item["id"] for item in listed.json()["entries"]] == [another_occurrence.json()["entry"]["id"]]
            recipe_after = await _as(client, owner, "GET", f"/v1/households/{household}/recipes/{recipe}")
            assert recipe_after.status_code == 200
            assert recipe_after.json()["recipe"]["id"] == recipe
            assert recipe_after.json()["recipe"]["archived_at"] is None
    finally:
        app.dependency_overrides.clear()
        _cleanup(meal_plan_engine, [household, other], [owner, member, outsider, removed])


@pytest.mark.anyio
async def test_archived_recipe_remains_visible_and_unchanged_assignment_can_move_but_not_be_added(meal_plan_engine: Engine) -> None:
    with meal_plan_engine.begin() as connection:
        owner = _user(connection, "archived-plan-owner")
        household = _household(connection, owner, "Archived recipe plan")
        item = _food(connection, household, "Tomatoes")
        archived_recipe = _recipe(connection, household, owner, [(item, "1", "unit", None)])
        active_recipe = _recipe(connection, household, owner, [(item, "2", "unit", None)])

    app.dependency_overrides.clear()
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:
            week = await _as(client, owner, "GET", f"/v1/households/{household}/meal-plan")
            monday = week.json()["week_start"]
            created = await _as(client, owner, "POST", f"/v1/households/{household}/meal-plan/entries", json={"planned_for": monday, "meal_slot": "dinner", "recipe_id": archived_recipe})
            assert created.status_code == 201, created.text
            entry = created.json()["entry"]
            with meal_plan_engine.begin() as connection:
                connection.execute(text("UPDATE household_recipes SET archived_at=CURRENT_TIMESTAMP WHERE id=:id"), {"id": archived_recipe})

            visible = await _as(client, owner, "GET", f"/v1/households/{household}/meal-plan")
            assert visible.json()["entries"][0]["archived_at"] is not None
            cannot_add = await _as(client, owner, "POST", f"/v1/households/{household}/meal-plan/entries", json={"planned_for": monday, "meal_slot": "lunch", "recipe_id": archived_recipe})
            assert cannot_add.status_code == 409
            assert cannot_add.json()["detail"]["code"] == "MEAL_PLAN_RECIPE_ARCHIVED"

            moved_day = (date.fromisoformat(monday) + timedelta(days=1)).isoformat()
            unchanged_recipe = await _as(client, owner, "PATCH", f"/v1/households/{household}/meal-plan/entries/{entry['id']}", json={"planned_for": moved_day, "meal_slot": "dinner", "recipe_id": archived_recipe, "expected_revision": 1})
            assert unchanged_recipe.status_code == 200, unchanged_recipe.text
            changed_recipe = await _as(client, owner, "PATCH", f"/v1/households/{household}/meal-plan/entries/{entry['id']}", json={"planned_for": moved_day, "meal_slot": "dinner", "recipe_id": active_recipe, "expected_revision": 2})
            assert changed_recipe.status_code == 200 and changed_recipe.json()["entry"]["recipe_id"] == active_recipe
    finally:
        app.dependency_overrides.clear()
        _cleanup(meal_plan_engine, [household], [owner])


@pytest.mark.anyio
async def test_shopping_review_aggregates_exact_units_keeps_unknown_separate_and_retries_idempotently(meal_plan_engine: Engine) -> None:
    with meal_plan_engine.begin() as connection:
        owner = _user(connection, "review-owner")
        member = _user(connection, "review-member")
        outsider = _user(connection, "review-outsider")
        household = _household(connection, owner, "Review household")
        connection.execute(text("INSERT INTO household_members (household_id,user_id,role) VALUES (:household,:member,'member')"), {"household": household, "member": member})
        seed_full_member(connection, household, member)
        beans = _food(connection, household, "Beans")
        rice = _food(connection, household, "Rice")
        first_recipe = _recipe(connection, household, owner, [(beans, "1", "cup", None), (rice, None, None, None)])
        second_recipe = _recipe(connection, household, owner, [(beans, "0.5", "cup", None), (beans, "2", "gram", None)])
        list_id = connection.execute(text("SELECT id::text FROM shopping_lists WHERE household_id=:id"), {"id": household}).scalar_one()
        # A different measurement does not create a second Shopping row for the same Catalog item.
        connection.execute(text("""INSERT INTO shopping_list_items (household_id,shopping_list_id,name,created_by_user_id,catalog_item_id,amount,recipe_unit_code,recipe_unit_dimension)
            VALUES (:household,:list,'Beans',:owner,:beans,3,'milliliter','volume')"""), {"household": household, "list": list_id, "owner": owner, "beans": beans})
        section_id = connection.execute(text("""
            INSERT INTO catalog_store_sections (household_id, name) VALUES (:home, 'Bulk Foods') RETURNING id
        """), {"home": household}).scalar_one()
        connection.execute(text("UPDATE catalog_items SET store_section_id=:section WHERE id IN (:rice,:beans)"),
                           {"section": section_id, "rice": rice, "beans": beans})
        manual_beans_id = connection.execute(text("SELECT id::text FROM shopping_list_items WHERE household_id=:household AND catalog_item_id=:beans"), {"household": household, "beans": beans}).scalar_one()

    app.dependency_overrides.clear()
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:
            week = await _as(client, owner, "GET", f"/v1/households/{household}/meal-plan")
            monday = week.json()["week_start"]
            created_entries = {}
            for slot, recipe in (("breakfast", first_recipe), ("dinner", second_recipe)):
                response = await _as(client, owner, "POST", f"/v1/households/{household}/meal-plan/entries", json={"planned_for": monday, "meal_slot": slot, "recipe_id": recipe})
                assert response.status_code == 201, response.text
                created_entries[slot] = response.json()["entry"]
            review_path = f"/v1/households/{household}/meal-plan/shopping-review?week_start={monday}"
            review_response = await _as(client, owner, "GET", review_path)
            assert review_response.status_code == 200, review_response.text
            review = review_response.json()
            outsider_read = await _as(client, outsider, "GET", review_path)
            outsider_write = await _as(client, outsider, "POST", f"/v1/households/{household}/meal-plan/shopping", json={
                "week_start": monday, "review_token": review["review_token"], "request_id": str(uuid4()),
                "selected_need_keys": [review["needs"][0]["need_key"]],
                "amount_overrides": {review["needs"][0]["need_key"]: "1"},
            })
            assert outsider_read.status_code == outsider_write.status_code == 404
            beans_cup = next(need for need in review["needs"] if need["name"] == "Beans" and need["unit_label"] == "Cup")
            beans_gram = next(need for need in review["needs"] if need["name"] == "Beans" and need["unit_label"] == "Gram")
            rice_need = next(need for need in review["needs"] if need["name"] == "Rice")
            assert beans_cup["amount"] == "1.5" and len(beans_cup["sources"]) == 2
            assert beans_cup["default_selected"] is False
            assert beans_gram["amount"] == "2"
            assert beans_gram["default_selected"] is False
            assert rice_need["amount"] is None and rice_need["default_selected"] is True
            assert beans_cup["existing_matches"][0]["item_id"] == manual_beans_id
            assert rice_need["existing_matches"] == []
            existing_amount_override = await _as(client, owner, "POST", f"/v1/households/{household}/meal-plan/shopping", json={
                "week_start": monday, "review_token": review["review_token"], "request_id": str(uuid4()),
                "selected_need_keys": [beans_cup["need_key"]],
                "amount_overrides": {beans_cup["need_key"]: "1"},
            })
            assert existing_amount_override.status_code == 422

            # A same-week slot change keeps the quantities and source order,
            # but the old review must not confirm an out-of-date meal source.
            breakfast = created_entries["breakfast"]
            moved = await _as(client, owner, "PATCH", f"/v1/households/{household}/meal-plan/entries/{breakfast['id']}", json={
                "planned_for": monday, "meal_slot": "lunch", "recipe_id": first_recipe,
                "expected_revision": breakfast["edit_revision"],
            })
            assert moved.status_code == 200, moved.text
            stale_plan = await _as(client, owner, "POST", f"/v1/households/{household}/meal-plan/shopping", json={
                "week_start": monday, "review_token": review["review_token"], "request_id": str(uuid4()),
                "selected_need_keys": [beans_cup["need_key"]],
                "amount_overrides": {beans_cup["need_key"]: "1"},
            })
            assert stale_plan.status_code == 409
            assert stale_plan.json()["detail"]["code"] == "MEAL_PLAN_REVIEW_STALE"
            review_response = await _as(client, owner, "GET", review_path)
            assert review_response.status_code == 200, review_response.text
            review = review_response.json()
            beans_cup = next(need for need in review["needs"] if need["name"] == "Beans" and need["unit_label"] == "Cup")
            assert {source["meal_slot"] for source in beans_cup["sources"]} == {"lunch", "dinner"}

            # Editing a recipe after preview makes the review token stale.
            with meal_plan_engine.begin() as connection:
                connection.execute(text("UPDATE household_recipes SET edit_revision=edit_revision+1 WHERE id=:id"), {"id": first_recipe})
            stale_payload = {"week_start": monday, "review_token": review["review_token"], "request_id": str(uuid4()),
                             "selected_need_keys": [beans_cup["need_key"]], "amount_overrides": {beans_cup["need_key"]: "1"}}
            stale = await _as(client, owner, "POST", f"/v1/households/{household}/meal-plan/shopping", json=stale_payload)
            assert stale.status_code == 409 and stale.json()["detail"]["code"] == "MEAL_PLAN_REVIEW_STALE"
            review_response = await _as(client, owner, "GET", review_path)
            review = review_response.json()
            beans_cup = next(need for need in review["needs"] if need["name"] == "Beans" and need["unit_label"] == "Cup")
            with meal_plan_engine.begin() as connection:
                connection.execute(text("UPDATE catalog_items SET name='Black Beans', normalized_name='black beans' WHERE id=:id"), {"id": beans})
            renamed_item_stale = await _as(client, owner, "POST", f"/v1/households/{household}/meal-plan/shopping", json={
                "week_start": monday, "review_token": review["review_token"], "request_id": str(uuid4()),
                "selected_need_keys": [beans_cup["need_key"]],
            })
            assert renamed_item_stale.status_code == 409
            assert renamed_item_stale.json()["detail"]["code"] == "MEAL_PLAN_REVIEW_STALE"
            review_response = await _as(client, owner, "GET", review_path)
            review = review_response.json()
            beans_cup = next(need for need in review["needs"] if need["name"] == "Black Beans" and need["unit_label"] == "Cup")
            rice_need = next(need for need in review["needs"] if need["name"] == "Rice")

            # A manual Shopping amount edit after preview invalidates confirmation.
            with meal_plan_engine.begin() as connection:
                connection.execute(text("UPDATE shopping_list_items SET amount=4 WHERE id=:id"), {"id": manual_beans_id})
            changed_shopping = await _as(client, owner, "POST", f"/v1/households/{household}/meal-plan/shopping", json={
                "week_start": monday, "review_token": review["review_token"], "request_id": str(uuid4()),
                "selected_need_keys": [beans_cup["need_key"]],
            })
            assert changed_shopping.status_code == 409
            assert changed_shopping.json()["detail"]["code"] == "MEAL_PLAN_REVIEW_STALE"
            review_response = await _as(client, owner, "GET", review_path)
            review = review_response.json()
            beans_cup = next(need for need in review["needs"] if need["name"] == "Black Beans" and need["unit_label"] == "Cup")
            rice_need = next(need for need in review["needs"] if need["name"] == "Rice")

            request_id = str(uuid4())
            payload = {"week_start": monday, "review_token": review["review_token"], "request_id": request_id,
                       "selected_need_keys": [beans_cup["need_key"], rice_need["need_key"]]}
            added = await _as(client, owner, "POST", f"/v1/households/{household}/meal-plan/shopping", json=payload)
            assert added.status_code == 201, added.text
            assert len(added.json()["items"]) == 1 and added.json()["replayed"] is False
            shopping_after_add = await _as(client, owner, "GET", f"/v1/households/{household}/shopping-list")
            assert shopping_after_add.status_code == 200, shopping_after_add.text
            generated_rice = next(item for item in shopping_after_add.json()["shopping_list"]["items"] if item["id"] in {row["id"] for row in added.json()["items"]} and item["name"] == "Rice")
            existing_beans = next(item for item in shopping_after_add.json()["shopping_list"]["items"] if item["id"] == manual_beans_id)
            assert generated_rice["store_section_name"] == existing_beans["store_section_name"] == "Bulk Foods"
            assert (generated_rice["amount"], generated_rice["meal_plan_source"]) == (None, True)
            assert (existing_beans["amount"], existing_beans["meal_plan_source"]) == ("4", False)
            retry = await _as(client, owner, "POST", f"/v1/households/{household}/meal-plan/shopping", json=payload)
            assert retry.status_code == 201 and retry.json()["replayed"] is True
            assert [row["id"] for row in retry.json()["items"]] == [row["id"] for row in added.json()["items"]]
            reused_for_different_selection = await _as(client, owner, "POST", f"/v1/households/{household}/meal-plan/shopping", json={**payload, "selected_need_keys": [beans_cup["need_key"]]})
            assert reused_for_different_selection.status_code == 409
            assert reused_for_different_selection.json()["detail"]["code"] == "MEAL_PLAN_REQUEST_REUSED"
            another_member_replay = await _as(client, member, "POST", f"/v1/households/{household}/meal-plan/shopping", json=payload)
            assert another_member_replay.status_code == 409
            assert another_member_replay.json()["detail"]["code"] == "MEAL_PLAN_REQUEST_REUSED"
            with meal_plan_engine.connect() as connection:
                assert connection.execute(text("SELECT count(*) FROM shopping_list_items WHERE household_id=:id"), {"id": household}).scalar_one() == 2
                generated = connection.execute(text("""
                    SELECT name, amount::text AS amount, recipe_unit_code, catalog_item_id::text AS catalog_item_id,
                           meal_plan_request_id::text AS request_id
                    FROM shopping_list_items WHERE household_id=:household AND meal_plan_request_id=:request
                """), {"household": household, "request": request_id}).mappings().all()
                assert {(row["name"], row["amount"], row["recipe_unit_code"], row["catalog_item_id"]) for row in generated} == {
                    ("Rice", None, None, rice),
                }
                manual_beans = connection.execute(text("SELECT name,amount,is_checked FROM shopping_list_items WHERE id=:id"), {"id": manual_beans_id}).one()
                assert manual_beans.name == "Beans" and manual_beans.amount == Decimal(4) and manual_beans.is_checked is False
    finally:
        app.dependency_overrides.clear()
        _cleanup(meal_plan_engine, [household], [owner, member, outsider])


@pytest.mark.anyio
async def test_reviewed_shopping_amount_overrides_are_validated_and_idempotent(meal_plan_engine: Engine) -> None:
    with meal_plan_engine.begin() as connection:
        owner = _user(connection, "amount-override-owner")
        household = _household(connection, owner, "Amount override household")
        chicken = _food(connection, household, "Chicken")
        rice = _food(connection, household, "Rice")
        salt = _food(connection, household, "Salt")
        apples = _food(connection, household, "Apples")
        recipe = _recipe(connection, household, owner, [
            (chicken, "3", "pound", None),
            (rice, "2", "cup", None),
            (salt, None, None, None),
            (apples, "4", "unit", None),
        ])

    app.dependency_overrides.clear()
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:
            week = await _as(client, owner, "GET", f"/v1/households/{household}/meal-plan")
            monday = week.json()["week_start"]
            created_entry = await _as(client, owner, "POST", f"/v1/households/{household}/meal-plan/entries", json={
                "planned_for": monday, "meal_slot": "dinner", "recipe_id": recipe,
            })
            assert created_entry.status_code == 201, created_entry.text
            review_path = f"/v1/households/{household}/meal-plan/shopping-review?week_start={monday}"
            initial_review = (await _as(client, owner, "GET", review_path)).json()
            needs = {need["name"]: need for need in initial_review["needs"]}
            payload = {
                "week_start": monday,
                "review_token": initial_review["review_token"],
                "request_id": str(uuid4()),
                "selected_need_keys": [need["need_key"] for need in needs.values()],
                "amount_overrides": {
                    needs["Chicken"]["need_key"]: "1 1/2",
                    needs["Rice"]["need_key"]: "5",
                },
            }

            added = await _as(client, owner, "POST", f"/v1/households/{household}/meal-plan/shopping", json=payload)
            assert added.status_code == 201, added.text
            list_response = await _as(client, owner, "GET", f"/v1/households/{household}/shopping-list")
            assert list_response.status_code == 200, list_response.text
            generated = {item["name"]: item for item in list_response.json()["shopping_list"]["items"]}
            assert (generated["Chicken"]["amount"], generated["Chicken"]["unit_label"], generated["Chicken"]["unit_kind"]) == ("1.5", "Pound", "recipe")
            assert (generated["Rice"]["amount"], generated["Rice"]["unit_label"], generated["Rice"]["unit_kind"]) == ("5", "Cup", "recipe")
            assert (generated["Apples"]["amount"], generated["Apples"]["unit_label"], generated["Apples"]["unit_kind"]) == ("4", "Unit", "recipe")
            assert generated["Salt"]["amount"] is None

            replay = await _as(client, owner, "POST", f"/v1/households/{household}/meal-plan/shopping", json=payload)
            assert replay.status_code == 201 and replay.json()["replayed"] is True
            assert [item["id"] for item in replay.json()["items"]] == [item["id"] for item in added.json()["items"]]

            normalized_fraction_replay = await _as(client, owner, "POST", f"/v1/households/{household}/meal-plan/shopping", json={
                **payload,
                "amount_overrides": {**payload["amount_overrides"], needs["Chicken"]["need_key"]: "1.5"},
            })
            assert normalized_fraction_replay.status_code == 201 and normalized_fraction_replay.json()["replayed"] is True

            changed_amount_replay = await _as(client, owner, "POST", f"/v1/households/{household}/meal-plan/shopping", json={
                **payload,
                "amount_overrides": {**payload["amount_overrides"], needs["Chicken"]["need_key"]: "2"},
            })
            assert changed_amount_replay.status_code == 409
            assert changed_amount_replay.json()["detail"]["code"] == "MEAL_PLAN_REQUEST_REUSED"

            invalid_unselected = await _as(client, owner, "POST", f"/v1/households/{household}/meal-plan/shopping", json={
                **payload,
                "request_id": str(uuid4()),
                "selected_need_keys": [needs["Chicken"]["need_key"]],
                "amount_overrides": {needs["Rice"]["need_key"]: "1"},
            })
            assert invalid_unselected.status_code == 422

            unknown_need = await _as(client, owner, "POST", f"/v1/households/{household}/meal-plan/shopping", json={
                **payload,
                "request_id": str(uuid4()),
                "selected_need_keys": [needs["Chicken"]["need_key"]],
                "amount_overrides": {"not-a-need": "1"},
            })
            assert unknown_need.status_code == 422

            current_review = (await _as(client, owner, "GET", review_path)).json()
            current_salt = next(need for need in current_review["needs"] if need["name"] == "Salt")
            current_chicken = next(need for need in current_review["needs"] if need["name"] == "Chicken")
            invalid_value = await _as(client, owner, "POST", f"/v1/households/{household}/meal-plan/shopping", json={
                "week_start": monday,
                "review_token": current_review["review_token"],
                "request_id": str(uuid4()),
                "selected_need_keys": [current_chicken["need_key"]],
                "amount_overrides": {current_chicken["need_key"]: "0"},
            })
            assert invalid_value.status_code == 422
            unknown_total = await _as(client, owner, "POST", f"/v1/households/{household}/meal-plan/shopping", json={
                "week_start": monday,
                "review_token": current_review["review_token"],
                "request_id": str(uuid4()),
                "selected_need_keys": [current_salt["need_key"]],
                "amount_overrides": {current_salt["need_key"]: "1"},
            })
            assert unknown_total.status_code == 422

            with meal_plan_engine.connect() as connection:
                assert connection.execute(text("SELECT count(*) FROM shopping_list_items WHERE household_id=:id"), {"id": household}).scalar_one() == 4
    finally:
        app.dependency_overrides.clear()
        _cleanup(meal_plan_engine, [household], [owner])


@pytest.mark.anyio
async def test_custom_units_normalize_for_aggregation_and_existing_match_detection(meal_plan_engine: Engine) -> None:
    with meal_plan_engine.begin() as connection:
        owner = _user(connection, "custom-unit-owner")
        household = _household(connection, owner, "Custom unit household")
        salt = _food(connection, household, "Salt")
        recipes = [
            _recipe(connection, household, owner, [(salt, "1", None, "pinch")]),
            _recipe(connection, household, owner, [(salt, "2", None, "  Pinch   ")]),
        ]
        list_id = connection.execute(text("SELECT id::text FROM shopping_lists WHERE household_id=:id"), {"id": household}).scalar_one()
        existing_item_id = connection.execute(text("""
            INSERT INTO shopping_list_items (household_id,shopping_list_id,name,created_by_user_id,catalog_item_id,custom_unit_label)
            VALUES (:household,:list,'Salt',:owner,:salt,' PINCH ')
            RETURNING id::text
        """), {"household": household, "list": list_id, "owner": owner, "salt": salt}).scalar_one()

    app.dependency_overrides.clear()
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:
            week = await _as(client, owner, "GET", f"/v1/households/{household}/meal-plan")
            monday = week.json()["week_start"]
            for slot, recipe_id in (("breakfast", recipes[0]), ("dinner", recipes[1])):
                created = await _as(client, owner, "POST", f"/v1/households/{household}/meal-plan/entries", json={"planned_for": monday, "meal_slot": slot, "recipe_id": recipe_id})
                assert created.status_code == 201, created.text
            response = await _as(client, owner, "GET", f"/v1/households/{household}/meal-plan/shopping-review?week_start={monday}")
            assert response.status_code == 200, response.text
            need = next(value for value in response.json()["needs"] if value["name"] == "Salt")
            assert need["amount"] == "3"
            assert " ".join(need["custom_unit_label"].split()).casefold() == "pinch"
            assert need["default_selected"] is False
            assert need["existing_matches"] == [{"kind": "exact", "item_id": existing_item_id, "name": "Salt"}]
    finally:
        app.dependency_overrides.clear()
        _cleanup(meal_plan_engine, [household], [owner])


def test_concurrent_slot_claims_allow_exactly_one_household_member(meal_plan_engine: Engine) -> None:
    with meal_plan_engine.begin() as connection:
        owner = _user(connection, "concurrent-owner")
        household = _household(connection, owner, "Concurrent meal plan")
        item = _food(connection, household, "Eggs")
        recipe = _recipe(connection, household, owner, [(item, "1", "unit", None)])
        today = connection.execute(text("SELECT (timezone(time_zone,CURRENT_TIMESTAMP))::date FROM households WHERE id=:id"), {"id": household}).scalar_one()
        monday = today.fromordinal(today.toordinal() - today.weekday()).isoformat()
    user = CurrentUser(owner, "concurrent@example.com", "Meal Plan Test")

    def claim():
        try:
            return create_entry(user, household, monday, "breakfast", recipe, meal_plan_engine)
        except HTTPException as error:  # The loser must receive the domain conflict, not a second row.
            return error

    try:
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(lambda _: claim(), range(2)))
        assert sum(isinstance(result, dict) for result in results) == 1
        assert sum(isinstance(result, HTTPException) and result.status_code == 409 for result in results) == 1
        with meal_plan_engine.connect() as connection:
            assert connection.execute(text("SELECT count(*) FROM household_meal_plan_entries WHERE household_id=:id AND planned_for=:day AND meal_slot='breakfast'"), {"id": household, "day": monday}).scalar_one() == 1
    finally:
        _cleanup(meal_plan_engine, [household], [owner])


def test_household_archive_serializes_with_shopping_item_add(meal_plan_engine: Engine) -> None:
    with meal_plan_engine.begin() as connection:
        owner = _user(connection, "archive-review-owner")
        household = _household(connection, owner, "Archive review race")
        catalog_item = _food(connection, household, "Apples")
    current_user = CurrentUser(owner, "archive-review@example.com", "Meal Plan Test")
    application_name = f"shopping-archive-race-{uuid4().hex}"
    mutation_engine = create_engine(
        meal_plan_engine.url,
        pool_size=2,
        max_overflow=0,
        connect_args={"application_name": application_name},
    )
    holder = meal_plan_engine.connect()
    transaction = holder.begin()
    holder_pid = holder.execute(text("SELECT pg_backend_pid()")).scalar_one()
    holder.execute(text("SELECT id FROM households WHERE id=:id FOR UPDATE"), {"id": household})

    def wait_for_blocked_writers(expected: int) -> None:
        deadline = monotonic() + 10
        while monotonic() < deadline:
            with meal_plan_engine.connect() as observer:
                blocked = observer.execute(text("""
                    WITH RECURSIVE blocking_chain(waiting_pid, blocker_pid, visited) AS (
                        SELECT activity.pid, blocker.pid, ARRAY[activity.pid]
                        FROM pg_stat_activity AS activity
                        CROSS JOIN LATERAL unnest(pg_blocking_pids(activity.pid)) AS blocker(pid)
                        WHERE activity.wait_event_type = 'Lock'
                          AND activity.application_name = :application_name
                        UNION ALL
                        SELECT chain.waiting_pid, next_blocker.pid, chain.visited || chain.blocker_pid
                        FROM blocking_chain AS chain
                        JOIN pg_stat_activity AS blocker_activity ON blocker_activity.pid = chain.blocker_pid
                        CROSS JOIN LATERAL unnest(pg_blocking_pids(blocker_activity.pid)) AS next_blocker(pid)
                        WHERE NOT chain.blocker_pid = ANY(chain.visited)
                    )
                    SELECT count(DISTINCT waiting_pid) FROM blocking_chain WHERE blocker_pid = :holder_pid
                """), {"holder_pid": holder_pid, "application_name": application_name}).scalar_one()
            if blocked >= expected:
                return
            sleep(0.01)
        raise AssertionError(f"Expected {expected} transaction(s) to be waiting on the household row lock.")

    def add():
        try:
            return add_item(current_user, household, catalog_item, {}, mutation_engine)
        except HTTPException as error:
            return error

    def archive():
        try:
            delete_household(current_user, household, mutation_engine)
            return None
        except HTTPException as error:
            return error

    try:
        with ThreadPoolExecutor(max_workers=2) as pool:
            try:
                archive_future = pool.submit(archive)
                wait_for_blocked_writers(1)
                add_future = pool.submit(add)
                wait_for_blocked_writers(2)
                transaction.commit()
                archive_result = archive_future.result(timeout=10)
                add_result = add_future.result(timeout=10)
            finally:
                # Release the holder before the executor joins workers if an
                # assertion fails while either request is waiting on its lock.
                if transaction.is_active:
                    transaction.rollback()
        assert archive_result is None
        assert isinstance(add_result, HTTPException) and add_result.status_code == 404
        with meal_plan_engine.connect() as connection:
            assert connection.execute(text("SELECT deleted_at IS NOT NULL FROM households WHERE id=:id"), {"id": household}).scalar_one()
            item_count = connection.execute(text("SELECT count(*) FROM shopping_list_items WHERE household_id=:id"), {"id": household}).scalar_one()
            assert item_count == 0
    finally:
        if transaction.is_active:
            transaction.rollback()
        holder.close()
        mutation_engine.dispose()
        _cleanup(meal_plan_engine, [household], [owner])


def test_composite_foreign_keys_reject_cross_household_plan_and_shopping_references(meal_plan_engine: Engine) -> None:
    with meal_plan_engine.begin() as connection:
        owner_a = _user(connection, "fk-owner-a")
        owner_b = _user(connection, "fk-owner-b")
        household_a = _household(connection, owner_a, "FK household A")
        household_b = _household(connection, owner_b, "FK household B")
        item_a = _food(connection, household_a, "Cabbage")
        recipe_a = _recipe(connection, household_a, owner_a, [(item_a, "1", "unit", None)])
        list_b = connection.execute(text("SELECT id::text FROM shopping_lists WHERE household_id=:id"), {"id": household_b}).scalar_one()

        with pytest.raises(IntegrityError), connection.begin_nested():
            connection.execute(text("""
                INSERT INTO household_meal_plan_entries (household_id,planned_for,meal_slot,recipe_id,created_by_user_id)
                VALUES (:household,'2026-10-05','dinner',:recipe,:owner)
            """), {"household": household_b, "recipe": recipe_a, "owner": owner_b})
        with pytest.raises(IntegrityError), connection.begin_nested():
            connection.execute(text("""
                INSERT INTO shopping_list_items (household_id,shopping_list_id,name,catalog_item_id,created_by_user_id)
                VALUES (:household,:list,'Cross household',:catalog_item_id,:owner)
            """), {"household": household_a, "list": list_b, "owner": owner_a, "catalog_item_id": item_a})
    _cleanup(meal_plan_engine, [household_a, household_b], [owner_a, owner_b])


@pytest.mark.anyio
async def test_deleted_household_hides_plan_while_retaining_entries(meal_plan_engine: Engine) -> None:
    with meal_plan_engine.begin() as connection:
        owner = _user(connection, "archive-plan-owner")
        household = _household(connection, owner, "Retained meal plan")
        item = _food(connection, household, "Lentils")
        recipe = _recipe(connection, household, owner, [(item, "1", "cup", None)])
        today = connection.execute(text("SELECT (timezone(time_zone,CURRENT_TIMESTAMP))::date FROM households WHERE id=:id"), {"id": household}).scalar_one()
        monday = today.fromordinal(today.toordinal() - today.weekday()).isoformat()
        entry_id = connection.execute(text("""
            INSERT INTO household_meal_plan_entries (household_id,planned_for,meal_slot,recipe_id,created_by_user_id)
            VALUES (:household,:day,'dinner',:recipe,:owner) RETURNING id::text
        """), {"household": household, "day": monday, "recipe": recipe, "owner": owner}).scalar_one()

    app.dependency_overrides.clear()
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:
            deleted = await _as(client, owner, "DELETE", f"/v1/households/{household}")
            assert deleted.status_code == 204, deleted.text
            hidden = await _as(client, owner, "GET", f"/v1/households/{household}/meal-plan")
            assert hidden.status_code == 404
            with meal_plan_engine.connect() as connection:
                assert connection.execute(text("SELECT count(*) FROM household_meal_plan_entries WHERE household_id=:id AND id=:entry"), {"id": household, "entry": entry_id}).scalar_one() == 1
    finally:
        app.dependency_overrides.clear()
        _cleanup(meal_plan_engine, [household], [owner])


@pytest.mark.anyio
async def test_special_entries_keep_revision_ownership_and_shopping_semantics(meal_plan_engine: Engine) -> None:
    with meal_plan_engine.begin() as connection:
        owner = _user(connection, "special-owner")
        member = _user(connection, "special-member")
        outsider = _user(connection, "special-outsider")
        household = _household(connection, owner, "Special meals")
        connection.execute(text("INSERT INTO household_members (household_id,user_id,role) VALUES (:home,:user,'member')"), {"home": household, "user": member})
        seed_full_member(connection, household, member)
        food = _food(connection, household, "Beans")
        recipe = _recipe(connection, household, owner, [(food, "2", "cup", None)])
    app.dependency_overrides.clear()
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:
            base = f"/v1/households/{household}/meal-plan"
            week = (await _as(client, owner, "GET", base)).json()
            monday = week["week_start"]
            path = f"{base}/entries"
            leftovers = await _as(client, member, "POST", path, json={"planned_for": monday, "meal_slot": "breakfast", "entry_type": "leftovers", "detail": "  Chicken tacos  "})
            assert leftovers.status_code == 201, leftovers.text
            left = leftovers.json()["entry"]
            assert left["recipe_id"] is None and left["detail"] == "Chicken tacos" and left["entry_type"] == "leftovers"
            out = await _as(client, owner, "POST", path, json={"planned_for": monday, "meal_slot": "lunch", "entry_type": "eating_out", "detail": "  "})
            assert out.status_code == 201 and out.json()["entry"]["detail"] is None
            review_path = f"{base}/shopping-review?week_start={monday}"
            empty = await _as(client, owner, "GET", review_path)
            assert empty.status_code == 200 and empty.json()["needs"] == []
            for bad in [
                {"entry_type": "recipe"}, {"entry_type": "recipe", "recipe_id": recipe, "detail": "Cafe"},
                {"entry_type": "leftovers", "recipe_id": recipe}, {"entry_type": "eating_out", "detail": "x" * 161},
                {"entry_type": "other"}, {"entry_type": "leftovers", "detail": 5},
            ]:
                result = await _as(client, owner, "POST", path, json={"planned_for": monday, "meal_slot": "dinner", **bad})
                assert result.status_code == 422, result.text
            duplicate = await _as(client, owner, "POST", path, json={"planned_for": monday, "meal_slot": "breakfast", "recipe_id": recipe})
            assert duplicate.status_code == 409
            denied = await _as(client, outsider, "PATCH", f"{path}/{left['id']}", json={"planned_for": monday, "meal_slot": "breakfast", "entry_type": "eating_out", "expected_revision": 1})
            assert denied.status_code == 404
            changed = await _as(client, owner, "PATCH", f"{path}/{left['id']}", json={"planned_for": monday, "meal_slot": "breakfast", "recipe_id": recipe, "expected_revision": 1})
            assert changed.status_code == 200 and changed.json()["entry"]["entry_type"] == "recipe"
            review = (await _as(client, owner, "GET", review_path)).json()
            assert len(review["needs"]) == 1 and review["needs"][0]["amount"] == "2"
            assert len(review["needs"][0]["sources"]) == 1
            restored = await _as(client, owner, "PATCH", f"{path}/{left['id']}", json={"planned_for": monday, "meal_slot": "breakfast", "entry_type": "leftovers", "detail": "Dinner", "expected_revision": 2})
            assert restored.status_code == 200 and restored.json()["entry"]["edit_revision"] == 3
            stale = await _as(client, owner, "PATCH", f"{path}/{left['id']}", json={"planned_for": monday, "meal_slot": "breakfast", "entry_type": "eating_out", "detail": "Cafe", "expected_revision": 2})
            assert stale.status_code == 409
            stale_add = await _as(client, owner, "POST", f"{base}/shopping", json={"week_start": monday, "review_token": review["review_token"], "request_id": str(uuid4()), "selected_need_keys": [review["needs"][0]["need_key"]]})
            assert stale_add.status_code == 409 and stale_add.json()["detail"]["code"] == "MEAL_PLAN_REVIEW_STALE"
            assert (await _as(client, owner, "GET", review_path)).json()["needs"] == []
            listed = (await _as(client, owner, "GET", base)).json()["entries"]
            assert len(listed) == 2 and all(row["recipe_id"] is None and row["ingredient_count"] == 0 for row in listed)
            removed = await _as(client, owner, "DELETE", f"{path}/{left['id']}?expected_revision=3")
            assert removed.status_code == 204
            assert len((await _as(client, owner, "GET", base)).json()["entries"]) == 1
            assert (await _as(client, owner, "GET", f"/v1/households/{household}/recipes/{recipe}")).status_code == 200
    finally:
        app.dependency_overrides.clear()
        _cleanup(meal_plan_engine, [household], [owner, member, outsider])


@pytest.mark.anyio
async def test_explicit_windows_and_inclusive_shopping_ranges_preserve_plan_data(meal_plan_engine: Engine) -> None:
    with meal_plan_engine.begin() as connection:
        owner = _user(connection, "range-owner")
        outsider = _user(connection, "range-outsider")
        household = _household(connection, owner, "Personal date windows")
        food = _food(connection, household, "Range rice")
        recipe = _recipe(connection, household, owner, [(food, "2", "cup", None)])
    user = CurrentUser(owner, "range@example.com", "Range Test")
    for day in ["2026-12-23", "2026-12-24", "2026-12-30", "2027-01-06", "2027-01-23", "2027-01-24"]:
        create_entry(user, household, day, "dinner", recipe, meal_plan_engine)
    create_entry(user, household, "2027-01-02", "lunch", None, meal_plan_engine, entry_type="leftovers", detail="Rice")
    app.dependency_overrides.clear()
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:
            base = f"/v1/households/{household}/meal-plan"
            explicit = await _as(client, owner, "GET", f"{base}?start_date=2026-12-24")
            assert explicit.status_code == 200, explicit.text
            window = explicit.json()
            assert (window["week_start"], window["week_end"], window["week_offset"]) == ("2026-12-24", "2026-12-30", None)
            assert [entry["planned_for"] for entry in window["entries"]] == ["2026-12-24", "2026-12-30"]
            assert (await _as(client, outsider, "GET", f"{base}?start_date=2026-12-24")).status_code == 404
            assert (await _as(client, owner, "GET", f"{base}?start_date=2026-12-24&week_offset=0")).status_code == 422
            assert (await _as(client, owner, "GET", f"{base}?start_date=9999-12-31")).status_code == 422
            legacy = (await _as(client, owner, "GET", base)).json()
            assert legacy["week_offset"] == 0 and date.fromisoformat(legacy["week_start"]).weekday() == 0
            with meal_plan_engine.connect() as connection:
                today = connection.execute(text("SELECT timezone('America/Phoenix', CURRENT_TIMESTAMP)::date")).scalar_one()
            assert legacy["local_today"] == today.isoformat()
            reviews = {}
            for days, amount in [(1, "2"), (7, "4"), (14, "6"), (31, "8")]:
                end = (date(2026, 12, 24) + timedelta(days=days - 1)).isoformat()
                response = await _as(client, owner, "GET", f"{base}/shopping-review?week_start=2026-12-24&week_end={end}")
                assert response.status_code == 200, response.text
                review = reviews[days] = response.json()
                assert review["week_end"] == end
                assert len(review["needs"]) == 1 and review["needs"][0]["amount"] == amount
                assert all(source["meal_slot"] == "dinner" for source in review["needs"][0]["sources"])
            for query in ["week_start=2026-12-24&week_end=2026-12-23", "week_start=2026-12-24&week_end=2027-01-24", "week_start=2026-02-30&week_end=2026-03-01", "week_start=2026-12-24"]:
                assert (await _as(client, owner, "GET", f"{base}/shopping-review?{query}")).status_code == 422
            same_total = (await _as(client, owner, "GET", f"{base}/shopping-review?week_start=2026-12-24&week_end=2026-12-31")).json()
            assert same_total["needs"][0]["amount"] == reviews[7]["needs"][0]["amount"]
            assert same_total["review_token"] != reviews[7]["review_token"]
            need = reviews[31]["needs"][0]
            payload = {"week_start": "2026-12-24", "week_end": "2027-01-23", "review_token": reviews[14]["review_token"], "request_id": str(uuid4()), "selected_need_keys": [need["need_key"]]}
            stale = await _as(client, owner, "POST", f"{base}/shopping", json=payload)
            assert stale.status_code == 409 and stale.json()["detail"]["code"] == "MEAL_PLAN_REVIEW_STALE"
            payload.update(review_token=reviews[31]["review_token"], amount_overrides={need["need_key"]: "1/2"})
            added = await _as(client, owner, "POST", f"{base}/shopping", json=payload)
            assert added.status_code == 201 and not added.json()["replayed"]
            replay = await _as(client, owner, "POST", f"{base}/shopping", json=payload)
            assert replay.status_code == 201 and replay.json()["replayed"]
            reused = await _as(client, owner, "POST", f"{base}/shopping", json={**payload, "week_end": "2027-01-22"})
            assert reused.status_code == 409 and reused.json()["detail"]["code"] == "MEAL_PLAN_REQUEST_REUSED"
            assert (await _as(client, outsider, "POST", f"{base}/shopping", json=payload)).status_code == 404
            with meal_plan_engine.connect() as connection:
                assert connection.execute(text("SELECT count(*) FROM household_meal_plan_entries WHERE household_id=:home"), {"home": household}).scalar_one() == 7
                assert connection.execute(text("SELECT amount FROM shopping_list_items WHERE household_id=:home"), {"home": household}).scalar_one() == Decimal("0.5")
    finally:
        app.dependency_overrides.clear()
        _cleanup(meal_plan_engine, [household], [owner, outsider])


@pytest.mark.anyio
async def test_legacy_tokens_and_preexisting_successful_request_hashes_remain_compatible(meal_plan_engine: Engine) -> None:
    import hashlib

    with meal_plan_engine.begin() as connection:
        owner = _user(connection, "legacy-range-owner")
        household = _household(connection, owner, "Legacy retry")
    app.dependency_overrides.clear()
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:
            base = f"/v1/households/{household}/meal-plan"
            legacy = await _as(client, owner, "GET", f"{base}/shopping-review?week_start=2026-10-05")
            expected_token = hashlib.sha256(b'{"shopping":[],"sources":[],"week_start":"2026-10-05"}').hexdigest()
            assert legacy.status_code == 200 and legacy.json()["review_token"] == expected_token
            explicit = (await _as(client, owner, "GET", f"{base}/shopping-review?week_start=2026-10-05&week_end=2026-10-11")).json()
            other_end = (await _as(client, owner, "GET", f"{base}/shopping-review?week_start=2026-10-05&week_end=2026-10-12")).json()
            assert len({expected_token, explicit["review_token"], other_end["review_token"]}) == 3
            request_id = str(uuid4())
            # Frozen historical wire identity, independent of current hash helpers.
            historical = ('{"keys":["old-need"],"review_token":"' + 'a' * 64 + '","week_start":"2026-10-05"}').encode()
            with meal_plan_engine.begin() as connection:
                connection.execute(text("INSERT INTO shopping_list_meal_plan_requests (household_id,request_id,created_by_user_id,request_hash) VALUES (:home,:request,:owner,:hash)"), {"home": household, "request": request_id, "owner": owner, "hash": hashlib.sha256(historical).hexdigest()})
            payload = {"week_start": "2026-10-05", "review_token": "a" * 64, "request_id": request_id, "selected_need_keys": ["old-need"]}
            replay = await _as(client, owner, "POST", f"{base}/shopping", json=payload)
            assert replay.status_code == 201 and replay.json() == {"items": [], "replayed": True}
            changed = await _as(client, owner, "POST", f"{base}/shopping", json={**payload, "week_end": "2026-10-11"})
            assert changed.status_code == 409 and changed.json()["detail"]["code"] == "MEAL_PLAN_REQUEST_REUSED"
    finally:
        app.dependency_overrides.clear()
        _cleanup(meal_plan_engine, [household], [owner])
