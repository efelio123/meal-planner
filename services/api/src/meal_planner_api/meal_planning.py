"""Household-scoped weekly plans and deliberate shopping review."""

import hashlib
import json
import re
from datetime import date, timedelta
from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import Engine, text
from sqlalchemy.exc import IntegrityError

from meal_planner_api.current_user import CurrentUser
from meal_planner_api.database import get_engine
from meal_planner_api.household_management import lock_household
from meal_planner_api.permissions import require_permissions
from meal_planner_api.recipes import _parse_amount

SLOTS = {"breakfast", "lunch", "dinner"}


def _not_found() -> HTTPException:
    return HTTPException(status_code=404, detail="Household or planned meal not found")


def _invalid(message: str) -> HTTPException:
    return HTTPException(status_code=422, detail=message)


def _conflict(code: str, message: str) -> HTTPException:
    return HTTPException(status_code=409, detail={"code": code, "message": message})


def _date(value: str) -> date:
    try:
        parsed = date.fromisoformat(value)
    except ValueError as error:
        raise _invalid("Use a valid calendar date.") from error
    if parsed.isoformat() != value:
        raise _invalid("Use a valid calendar date in YYYY-MM-DD format.")
    return parsed


def _week_start(value: str) -> date:
    week_start = _date(value)
    if week_start.weekday() != 0:
        raise _invalid("The shopping review must start on a Monday.")
    return week_start


def _review_range(start: str, end: str | None) -> tuple[date, date]:
    first = _week_start(start) if end is None else _date(start)
    try:
        last = first + timedelta(days=6) if end is None else _date(end)
    except OverflowError as error:
        raise _invalid("Use a valid calendar date range.") from error
    if not 1 <= (last - first).days + 1 <= 31:
        raise _invalid("Choose a shopping period of 1 to 31 days, with the end on or after the start.")
    return first, last


def _week_range(local_today: date, week_offset: int = 0) -> tuple[date, date]:
    monday = local_today - timedelta(days=local_today.weekday()) + timedelta(weeks=week_offset)
    return monday, monday + timedelta(days=6)


def _entry(row) -> dict:
    result = dict(row)
    result["planned_for"] = result["planned_for"].isoformat()
    return result


def _amount_text(value: Decimal) -> str:
    return format(value.normalize(), "f")


def _normalized_label(value: str | None) -> str | None:
    if value is None:
        return None
    return re.sub(r"\s+", " ", value.strip()).lower()


def _normalize_amount_overrides(selected_need_keys: list[str], amount_overrides: dict[str, str] | None) -> dict[str, Decimal]:
    if not amount_overrides:
        return {}
    selected = set(selected_need_keys)
    if any(need_key not in selected for need_key in amount_overrides):
        raise _invalid("Amount adjustments must match selected ingredients.")
    normalized: dict[str, Decimal] = {}
    for need_key, value in amount_overrides.items():
        amount = _parse_amount(value)
        if amount is None or amount <= 0:
            raise _invalid("Enter a positive amount to buy, or deselect the ingredient.")
        normalized[need_key] = amount
    return normalized


def get_week(user: CurrentUser, household_id: str, week_offset: int | None = None, engine: Engine | None = None, *, start_date: str | None = None) -> dict:
    if start_date is not None and week_offset is not None:
        raise _invalid("Choose a start date or a week offset, not both.")
    explicit_start = _date(start_date) if start_date is not None else None
    if explicit_start is not None and explicit_start > date.max - timedelta(days=6):
        raise _invalid("Choose a start date with seven available calendar days.")
    offset = week_offset or 0
    with (engine or get_engine()).connect() as connection:
        rows = connection.execute(text("""
            WITH authorized_week AS (
                SELECT authorized_household.*,
                    COALESCE(CAST(:start_date AS date),
                        (authorized_household.local_today
                        - (EXTRACT(ISODOW FROM authorized_household.local_today)::integer - 1)
                        + CAST(:week_offset AS integer) * 7)::date) AS week_start
                FROM (
                    SELECT h.id, h.time_zone,
                        (timezone(h.time_zone, CURRENT_TIMESTAMP))::date AS local_today
                    FROM households h JOIN household_members hm ON hm.household_id = h.id
                    WHERE h.id = :household_id AND hm.user_id = :user_id
                      AND hm.removed_at IS NULL AND h.deleted_at IS NULL
                ) authorized_household
            )
            SELECT authorized_week.time_zone, authorized_week.local_today,
                authorized_week.week_start,
                entry.id::text AS id, entry.planned_for, entry.meal_slot,
                entry.recipe_id::text AS recipe_id, entry.entry_type, entry.detail, entry.edit_revision,
                recipe.name AS recipe_name, recipe.cover_kind, recipe.cover_emoji,
                recipe.archived_at, recipe.needs_review,
                (SELECT count(*)::int FROM household_recipe_ingredients ingredient
                 WHERE ingredient.household_id = entry.household_id AND ingredient.recipe_id = recipe.id) AS ingredient_count
            FROM authorized_week
            LEFT JOIN household_meal_plan_entries entry
                ON entry.household_id = authorized_week.id
                AND entry.planned_for BETWEEN authorized_week.week_start AND authorized_week.week_start + 6
            LEFT JOIN household_recipes recipe
                ON recipe.household_id = entry.household_id AND recipe.id = entry.recipe_id
            ORDER BY entry.planned_for,
                array_position(ARRAY['breakfast','lunch','dinner'], entry.meal_slot)
        """), {"household_id": household_id, "user_id": user.id, "week_offset": offset, "start_date": explicit_start}).mappings().all()
        if not rows:
            raise _not_found()
        household = rows[0]
        today = household["local_today"]
        monday = household["week_start"]
        sunday = monday + timedelta(days=6)
    return {
        "time_zone": household["time_zone"],
        "local_today": today.isoformat(),
        "week_start": monday.isoformat(),
        "week_end": sunday.isoformat(),
        "week_offset": offset if explicit_start is None else None,
        "entries": [_entry(row) for row in rows if row["id"] is not None],
    }


def _validate_recipe(connection, household_id: str, recipe_id: str) -> None:
    recipe = connection.execute(text("""
        SELECT archived_at,needs_review FROM household_recipes WHERE household_id = :household_id AND id = :recipe_id
    """), {"household_id": household_id, "recipe_id": recipe_id}).mappings().one_or_none()
    if recipe is None:
        raise _not_found()
    if recipe["needs_review"]:
        raise _conflict("RECIPE_NEEDS_REVIEW", "Review this recipe’s ingredients before planning it.")
    if recipe["archived_at"] is not None:
        raise _conflict("MEAL_PLAN_RECIPE_ARCHIVED", "Choose an active recipe for a planned meal.")


def _entry_values(entry_type: str, recipe_id: str | None, detail: str | None) -> tuple[str, str | None, str | None]:
    if entry_type not in {"recipe", "leftovers", "eating_out"}:
        raise _invalid("Choose a recipe, leftovers, or eating out.")
    detail = (detail.strip() or None) if detail is not None else None
    if detail is not None and len(detail) > 160:
        raise _invalid("Meal details must be 160 characters or fewer.")
    if entry_type == "recipe":
        if not recipe_id or detail is not None:
            raise _invalid("Recipe meals require a recipe and no special-meal detail.")
    elif recipe_id is not None:
        raise _invalid("Leftovers and eating out cannot reference a recipe.")
    return entry_type, recipe_id, detail


def create_entry(user: CurrentUser, household_id: str, planned_for: str, meal_slot: str, recipe_id: str | None, engine: Engine | None = None, *, entry_type: str = "recipe", detail: str | None = None) -> dict:
    entry_type, recipe_id, detail = _entry_values(entry_type, recipe_id, detail)
    day = _date(planned_for)
    if meal_slot not in SLOTS:
        raise _invalid("Choose breakfast, lunch, or dinner.")
    with (engine or get_engine()).begin() as connection:
        lock_household(connection, household_id, user.id)
        require_permissions(connection, household_id, user.id, "plan.add")
        if recipe_id is not None:
            _validate_recipe(connection, household_id, recipe_id)
        try:
            row = connection.execute(text("""
                INSERT INTO household_meal_plan_entries (household_id, planned_for, meal_slot, recipe_id, entry_type, detail, created_by_user_id)
                VALUES (:household_id, :planned_for, :meal_slot, :recipe_id, :entry_type, :detail, :user_id)
                RETURNING id::text AS id, planned_for, meal_slot, recipe_id::text AS recipe_id, entry_type, detail, edit_revision
            """), {"household_id": household_id, "planned_for": day, "meal_slot": meal_slot, "recipe_id": recipe_id, "entry_type": entry_type, "detail": detail, "user_id": user.id}).mappings().one()
        except IntegrityError as error:
            if getattr(getattr(error, "orig", None), "sqlstate", None) == "23505":
                raise _conflict("MEAL_PLAN_SLOT_OCCUPIED", "That day and meal already has a planned meal.") from error
            raise
        return _entry(row)


def update_entry(user: CurrentUser, household_id: str, entry_id: str, planned_for: str, meal_slot: str, recipe_id: str | None, expected_revision: int, engine: Engine | None = None, *, entry_type: str = "recipe", detail: str | None = None) -> dict:
    entry_type, recipe_id, detail = _entry_values(entry_type, recipe_id, detail)
    day = _date(planned_for)
    if meal_slot not in SLOTS:
        raise _invalid("Choose breakfast, lunch, or dinner.")
    with (engine or get_engine()).begin() as connection:
        lock_household(connection, household_id, user.id)
        require_permissions(connection, household_id, user.id, "plan.edit", resource=("household_meal_plan_entries", entry_id))
        current = connection.execute(text("""
            SELECT edit_revision, recipe_id::text AS recipe_id FROM household_meal_plan_entries
            WHERE household_id = :household_id AND id = :entry_id FOR UPDATE
        """), {"household_id": household_id, "entry_id": entry_id}).mappings().one_or_none()
        if current is None:
            raise _not_found()
        if current["edit_revision"] != expected_revision:
            raise _conflict("MEAL_PLAN_REVISION_CONFLICT", "This planned meal changed on another device. Refresh before saving.")
        if recipe_id is not None and current["recipe_id"] != recipe_id:
            _validate_recipe(connection, household_id, recipe_id)
        try:
            row = connection.execute(text("""
                UPDATE household_meal_plan_entries
                SET planned_for = :planned_for, meal_slot = :meal_slot, recipe_id = :recipe_id,
                    entry_type = :entry_type, detail = :detail,
                    edit_revision = edit_revision + 1, updated_at = CURRENT_TIMESTAMP
                WHERE household_id = :household_id AND id = :entry_id
                RETURNING id::text AS id, planned_for, meal_slot, recipe_id::text AS recipe_id, entry_type, detail, edit_revision
            """), {"household_id": household_id, "entry_id": entry_id, "planned_for": day, "meal_slot": meal_slot, "recipe_id": recipe_id, "entry_type": entry_type, "detail": detail}).mappings().one()
        except IntegrityError as error:
            if getattr(getattr(error, "orig", None), "sqlstate", None) == "23505":
                raise _conflict("MEAL_PLAN_SLOT_OCCUPIED", "That day and meal already has a planned meal.") from error
            raise
        return _entry(row)


def delete_entry(user: CurrentUser, household_id: str, entry_id: str, expected_revision: int, engine: Engine | None = None) -> None:
    with (engine or get_engine()).begin() as connection:
        lock_household(connection, household_id, user.id)
        require_permissions(connection, household_id, user.id, "plan.remove", resource=("household_meal_plan_entries", entry_id))
        deleted = connection.execute(text("""
            DELETE FROM household_meal_plan_entries
            WHERE household_id = :household_id AND id = :entry_id AND edit_revision = :revision
            RETURNING id
        """), {"household_id": household_id, "entry_id": entry_id, "revision": expected_revision}).scalar_one_or_none()
        if deleted is None:
            exists = connection.execute(text("SELECT 1 FROM household_meal_plan_entries WHERE household_id=:household_id AND id=:entry_id"), {"household_id": household_id, "entry_id": entry_id}).scalar_one_or_none()
            if exists is None:
                raise _not_found()
            raise _conflict("MEAL_PLAN_REVISION_CONFLICT", "This planned meal changed on another device. Refresh before removing it.")


def _review_snapshot(connection, household_id: str, week_start: date, explicit_end: date | None = None) -> dict:
    review_end = explicit_end or week_start + timedelta(days=6)
    incomplete = connection.execute(text("""SELECT DISTINCT r.name FROM household_meal_plan_entries p
        JOIN household_recipes r ON r.id=p.recipe_id AND r.household_id=p.household_id
        WHERE p.household_id=:home AND p.planned_for BETWEEN :first AND :last AND r.needs_review
        ORDER BY r.name"""), {"home": household_id, "first": week_start, "last": review_end}).scalars().all()
    if incomplete:
        raise HTTPException(status_code=409, detail={"code": "RECIPE_NEEDS_REVIEW", "message": "Review recipe ingredients before building shopping needs.", "recipe_names": incomplete[:5]})
    week_end = explicit_end if explicit_end is not None else week_start + timedelta(days=6)
    rows = connection.execute(text("""
        SELECT entry.id::text AS entry_id, entry.planned_for, entry.meal_slot,
            entry.edit_revision AS entry_revision,
            recipe.id::text AS recipe_id, recipe.name AS recipe_name, recipe.edit_revision,
            ingredient.id::text AS ingredient_id, ingredient.catalog_item_id::text AS catalog_item_id,
            item.name AS catalog_item_name,
            ingredient.amount, ingredient.recipe_unit_code, ingredient.recipe_unit_dimension,
            units.label AS unit_label, ingredient.custom_unit_label, ingredient.note
        FROM household_meal_plan_entries entry
        JOIN household_recipes recipe ON recipe.household_id=entry.household_id AND recipe.id=entry.recipe_id
        JOIN household_recipe_ingredients ingredient ON ingredient.household_id=recipe.household_id AND ingredient.recipe_id=recipe.id
        JOIN catalog_items item ON item.household_id=ingredient.household_id AND item.id=ingredient.catalog_item_id
        LEFT JOIN recipe_measurement_units units ON units.code=ingredient.recipe_unit_code AND units.dimension=ingredient.recipe_unit_dimension
        WHERE entry.household_id=:household_id AND entry.entry_type='recipe' AND entry.planned_for BETWEEN :week_start AND :week_end
        ORDER BY entry.planned_for,
            array_position(ARRAY['breakfast','lunch','dinner'], entry.meal_slot),
            recipe.name, ingredient.position
    """), {"household_id": household_id, "week_start": week_start, "week_end": week_end}).mappings().all()
    shopping = connection.execute(text("""
        SELECT id::text AS id, name, lower(btrim(regexp_replace(name, '[[:space:]]+', ' ', 'g'))) AS normalized_name,
            catalog_item_id::text AS catalog_item_id, amount, recipe_unit_code, recipe_unit_dimension,
            custom_unit_label, meal_plan_request_id::text AS meal_plan_request_id
        FROM shopping_list_items WHERE household_id=:household_id
        ORDER BY id
    """), {"household_id": household_id}).mappings().all()

    grouped: dict[tuple, dict] = {}
    sources: list[dict] = []
    for row in rows:
        known_amount = row["amount"] is not None
        custom_unit = _normalized_label(row["custom_unit_label"])
        identity = (row["catalog_item_id"], row["recipe_unit_code"], row["recipe_unit_dimension"], custom_unit, known_amount)
        key = json.dumps(identity, separators=(",", ":"))
        need = grouped.setdefault(key, {
            "need_key": key,
            "catalog_item_id": row["catalog_item_id"],
            "name": row["catalog_item_name"],
            "amount": Decimal(0) if known_amount else None,
            "recipe_unit_code": row["recipe_unit_code"],
            "recipe_unit_dimension": row["recipe_unit_dimension"],
            "unit_label": row["unit_label"] or row["custom_unit_label"],
            "custom_unit_label": row["custom_unit_label"],
            "sources": [],
        })
        if known_amount:
            need["amount"] += Decimal(row["amount"])
        source = {
            "planned_for": row["planned_for"].isoformat(),
            "meal_slot": row["meal_slot"],
            "recipe_name": row["recipe_name"],
            "amount": _amount_text(Decimal(row["amount"])) if row["amount"] is not None else None,
            "unit_label": row["unit_label"] or row["custom_unit_label"],
            "note": row["note"],
        }
        need["sources"].append(source)
        sources.append({"entry_id": row["entry_id"], "planned_for": row["planned_for"].isoformat(),
                        "meal_slot": row["meal_slot"], "entry_revision": row["entry_revision"],
                        "recipe_id": row["recipe_id"], "recipe_revision": row["edit_revision"],
                        "ingredient_id": row["ingredient_id"], "catalog_item_name": row["catalog_item_name"],
                        "amount": _amount_text(Decimal(row["amount"])) if row["amount"] is not None else None,
                        "unit": identity})

    needs = []
    for need in grouped.values():
        # Shopping identity is the household Catalog item, independent of the
        # recipe measurement or the amount already on the list.
        exact = [item for item in shopping if item["catalog_item_id"] == need["catalog_item_id"]]
        possible = [item for item in shopping if item["catalog_item_id"] is None and item["normalized_name"] == _normalized_label(need["name"])]
        need["existing_matches"] = [{"kind": "exact", "item_id": item["id"], "name": item["name"]} for item in exact]
        need["existing_matches"].extend({"kind": "possible", "item_id": item["id"], "name": item["name"]} for item in possible)
        need["default_selected"] = not exact and not possible
        if need["amount"] is not None:
            need["amount"] = _amount_text(need["amount"])
        needs.append(need)
    needs.sort(key=lambda item: (item["name"].casefold(), item["unit_label"] or "", item["need_key"]))
    identity = {"week_start": week_start.isoformat(), "sources": sources, "shopping": [dict(row) for row in shopping]}
    # Keep legacy tokens byte-for-byte; explicit ranges bind both endpoints.
    if explicit_end is not None:
        identity["week_end"] = explicit_end.isoformat()
    canonical = json.dumps(identity, sort_keys=True, default=str, separators=(",", ":"))
    review_token = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
    return {"week_start": week_start.isoformat(), "week_end": week_end.isoformat(), "review_token": review_token, "needs": needs}


def get_shopping_review(user: CurrentUser, household_id: str, week_start: str, engine: Engine | None = None, *, week_end: str | None = None) -> dict:
    first, last = _review_range(week_start, week_end)
    with (engine or get_engine()).begin() as connection:
        lock_household(connection, household_id, user.id)
        return _review_snapshot(connection, household_id, first, last if week_end is not None else None)


def add_reviewed_needs(user: CurrentUser, household_id: str, week_start: str, review_token: str, request_id: str, selected_need_keys: list[str], engine: Engine | None = None, amount_overrides: dict[str, str] | None = None, *, week_end: str | None = None) -> dict:
    first, last = _review_range(week_start, week_end)
    keys = sorted(set(selected_need_keys))
    if not keys:
        raise _invalid("Select at least one item to add.")
    normalized_overrides = _normalize_amount_overrides(keys, amount_overrides)
    request_identity = {
        "week_start": first.isoformat(),
        "review_token": review_token,
        "keys": keys,
    }
    if week_end is not None:
        request_identity["week_end"] = last.isoformat()
    if normalized_overrides:
        request_identity["amount_overrides"] = {key: _amount_text(value) for key, value in sorted(normalized_overrides.items())}
    request_hash = hashlib.sha256(json.dumps(request_identity, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
    with (engine or get_engine()).begin() as connection:
        lock_household(connection, household_id, user.id)
        require_permissions(connection, household_id, user.id, "shopping.add")
        existing = connection.execute(text("""
            SELECT request_hash, created_by_user_id::text AS created_by_user_id
            FROM shopping_list_meal_plan_requests
            WHERE household_id=:household_id AND request_id=:request_id
        """), {"household_id": household_id, "request_id": request_id}).mappings().one_or_none()
        if existing is not None:
            if existing["created_by_user_id"] != user.id or existing["request_hash"] != request_hash:
                raise _conflict("MEAL_PLAN_REQUEST_REUSED", "This request ID was already used for a different selection.")
            inserted = connection.execute(text("""
                SELECT id::text AS id, name FROM shopping_list_items
                WHERE household_id=:household_id AND meal_plan_request_id=:request_id
                ORDER BY meal_plan_need_key COLLATE "C", id
            """), {"household_id": household_id, "request_id": request_id}).mappings().all()
            return {"items": [dict(row) for row in inserted], "replayed": True}

        snapshot = _review_snapshot(connection, household_id, first, last if week_end is not None else None)
        if snapshot["review_token"] != review_token:
            raise _conflict("MEAL_PLAN_REVIEW_STALE", "The plan or Shopping list changed. Refresh this review before adding items.")
        available = {item["need_key"]: item for item in snapshot["needs"]}
        if any(key not in available for key in normalized_overrides):
            raise _invalid("An amount adjustment must match a current ingredient need.")
        if any(available[key]["amount"] is None for key in normalized_overrides):
            raise _invalid("An amount cannot be set when the recipe quantity is unknown.")
        if any(key not in available for key in keys):
            raise _conflict("MEAL_PLAN_REVIEW_STALE", "The selected needs changed. Refresh this review before adding items.")
        if any(available[key]["existing_matches"] for key in normalized_overrides):
            raise _invalid("Shopping amount adjustments apply only to items that are not already on the list.")
        connection.execute(text("""
            INSERT INTO shopping_list_meal_plan_requests (household_id, request_id, created_by_user_id, request_hash)
            VALUES (:household_id, :request_id, :user_id, :request_hash)
        """), {"household_id": household_id, "request_id": request_id, "user_id": user.id, "request_hash": request_hash})
        created = []
        already_added_catalog_ids: set[str] = set()
        for key in keys:
            need = available[key]
            catalog_item_id = need["catalog_item_id"]
            if catalog_item_id in already_added_catalog_ids or connection.execute(text("""
                SELECT 1 FROM shopping_list_items
                WHERE household_id=:household_id AND catalog_item_id=:catalog_item_id
            """), {"household_id": household_id, "catalog_item_id": catalog_item_id}).scalar_one_or_none() is not None:
                continue
            unit_code = need["recipe_unit_code"]
            unit_dimension = need["recipe_unit_dimension"]
            custom_unit = need["custom_unit_label"]
            list_item = connection.execute(text("""
                INSERT INTO shopping_list_items (
                    household_id, shopping_list_id, name, created_by_user_id, catalog_item_id, amount,
                    recipe_unit_code, recipe_unit_dimension, custom_unit_label,
                    meal_plan_request_id, meal_plan_need_key
                )
                SELECT :household_id, list.id, :name, :user_id, :catalog_item_id, :amount,
                    :unit_code, :unit_dimension, :custom_unit, :request_id, :need_key
                FROM shopping_lists list WHERE list.household_id=:household_id
                RETURNING id::text AS id, name
            """), {"household_id": household_id, "name": need["name"], "user_id": user.id,
                    "catalog_item_id": need["catalog_item_id"], "amount": normalized_overrides.get(key, need["amount"]),
                    "unit_code": unit_code, "unit_dimension": unit_dimension,
                    "custom_unit": custom_unit, "request_id": request_id, "need_key": key}).mappings().one_or_none()
            if list_item is None:
                raise _not_found()
            created.append(dict(list_item))
            already_added_catalog_ids.add(catalog_item_id)
        return {"items": created, "replayed": False}
