"""Self-service erasure, explicit content handoff, and durable provider cleanup.

No personal data is retained in completed jobs. Digests are protected security
records, not anonymous analytics. Household locks serialize content and role edits.
"""

import base64
import hashlib
import hmac
import json
import os
from datetime import UTC, datetime
from uuid import uuid4

import httpx
from clerk_backend_api.models import ClerkBaseError
from fastapi import HTTPException
from sqlalchemy import text

from meal_planner_api import deletion_history as history
from meal_planner_api.auth import (
    CurrentIdentity,
    get_clerk_client,
    require_isolated_test_subject,
)
from meal_planner_api.database import get_engine

AUTHOR_TABLES = (
    "households",
    "household_invitations",
    "catalog_items",
    "household_recipes",
    "household_meal_plan_entries",
    "shopping_list_items",
    "shopping_list_meal_plan_requests",
)
CONTENT_TABLES = (
    "catalog_items",
    "household_recipes",
    "household_meal_plan_entries",
    "shopping_list_items",
)
HOME_TABLES = (
    "widget_operations",
    "widget_devices",
    "household_calendar_integrations",
    "shopping_list_items",
    "shopping_list_meal_plan_requests",
    "household_meal_plan_entries",
    "household_recipe_ingredients",
    "household_recipe_steps",
    "household_recipe_sections",
    "household_recipes",
    "catalog_items",
    "shopping_lists",
    "catalog_categories",
    "catalog_store_sections",
    "catalog_stores",
    "household_shopping_units",
    "catalog_household_seed_sets",
    "household_invitations",
    "household_members",
)
SNAPSHOT_TABLES = (
    "household_members",
    "catalog_items",
    "household_recipes",
    "household_recipe_ingredients",
    "household_recipe_sections",
    "household_recipe_steps",
    "household_meal_plan_entries",
    "shopping_list_items",
    "shopping_list_meal_plan_requests",
    "household_calendar_integrations",
    "household_invitations",
    "catalog_categories",
    "catalog_store_sections",
    "catalog_stores",
    "household_shopping_units",
)


def problem(code, message, status=409, **extra):
    return HTTPException(status, {"code": code, "message": message, **extra})


def key():
    value = os.environ.get("ACCOUNT_DELETION_SECRET", "")
    if len(value) < 32:
        raise problem(
            "ACCOUNT_DELETION_UNAVAILABLE",
            "Account deletion is temporarily unavailable. Please try again later.",
            503,
        )
    return value.encode()


def digest(value):
    return hmac.new(key(), value.encode(), hashlib.sha256).hexdigest()


def subject_digest(identity):
    return digest(f"subject:{identity.provider}:{identity.subject}")


def schema_ready(c):
    return c.execute(
        text("SELECT to_regclass('account_deletions') IS NOT NULL")
    ).scalar_one()


def assert_not_deleted(c, identity):
    require_isolated_test_subject(identity.subject)
    # Backward-compatible while the additive migration has not yet been applied.
    if not schema_ready(c):
        return
    if not os.environ.get("ACCOUNT_DELETION_SECRET"):
        if c.execute(
            text("SELECT EXISTS(SELECT 1 FROM account_deletions)")
        ).scalar_one():
            key()  # fail closed if a deployed key is missing; never ignore deny receipts
        return
    c.execute(
        text("SELECT pg_advisory_xact_lock(hashtextextended(:digest,0))"),
        {"digest": subject_digest(identity)},
    )
    if c.execute(
        text("SELECT 1 FROM account_deletions WHERE subject_digest=:digest"),
        {"digest": subject_digest(identity)},
    ).scalar_one_or_none():
        raise problem("ACCOUNT_DELETED", "This account has been deleted.", 403)


def assert_actor(c, user_id):
    if not c.execute(
        text("SELECT 1 FROM users WHERE id=:id AND deleted_at IS NULL FOR KEY SHARE"),
        {"id": user_id},
    ).scalar_one_or_none():
        raise problem("ACCOUNT_DELETED", "This account has been deleted.", 403)


def limit(c, scope, value, maximum):
    token = digest(f"limit:{scope}:{value}")
    hits = c.execute(
        text("""INSERT INTO account_deletion_rate_limits(key_digest,bucket,hits)
        VALUES(:key,CAST(floor(EXTRACT(EPOCH FROM clock_timestamp())/60) AS bigint),1)
        ON CONFLICT(key_digest,bucket) DO UPDATE SET hits=account_deletion_rate_limits.hits+1 RETURNING hits"""),
        {"key": token},
    ).scalar_one()
    if hits > maximum:
        raise problem(
            "ACCOUNT_DELETION_RATE_LIMIT",
            "Please wait a minute before trying again.",
            429,
        )


def _user(c, identity, *, lock=False):
    row = (
        c.execute(
            text(
                """SELECT id::text,normalized_email FROM users
        WHERE identity_provider=:provider AND identity_subject=:subject AND deleted_at IS NULL"""
                + (" FOR UPDATE" if lock else "")
            ),
            {"provider": identity.provider, "subject": identity.subject},
        )
        .mappings()
        .one_or_none()
    )
    if row is None:
        raise problem("ACCOUNT_DELETED", "This account is no longer available.", 403)
    return row


def _home_ids(c, user):
    params = {"actor": user["id"], "email": user["normalized_email"]}
    unions = [
        "SELECT household_id FROM household_members WHERE user_id=:actor",
        "SELECT household_id FROM household_invitations WHERE normalized_email=:email",
    ]
    for table in AUTHOR_TABLES:
        unions.append(
            f"SELECT {'id' if table == 'households' else 'household_id'} FROM {table} WHERE created_by_user_id=:actor"
        )
    unions.append(
        "SELECT household_id FROM shopping_list_items WHERE checked_by_user_id=:actor"
    )
    return list(
        c.execute(
            text(
                "SELECT DISTINCT household_id::text FROM ("
                + " UNION ".join(unions)
                + ") homes ORDER BY household_id::text"
            ),
            params,
        ).scalars()
    )


def _snapshot(c, user):
    actor = user["id"]
    homes = []
    private_graph = []
    for home in _home_ids(c, user):
        params = {"home": home, "actor": actor}
        household = (
            c.execute(
                text(
                    "SELECT id::text,name,deleted_at,updated_at,created_by_user_id::text FROM households WHERE id=:home"
                ),
                params,
            )
            .mappings()
            .one()
        )
        members = list(
            c.execute(
                text("""SELECT m.id::text,m.user_id::text,m.role,m.removed_at,u.display_name
            FROM household_members m JOIN users u ON u.id=m.user_id
            WHERE m.household_id=:home ORDER BY m.id"""),
                params,
            ).mappings()
        )
        active = [
            m
            for m in members
            if m["removed_at"] is None and household["deleted_at"] is None
        ]
        own = next((m for m in active if m["user_id"] == actor), None)
        others = [m for m in active if m["user_id"] != actor]
        former_owner = any(
            m["user_id"] == actor and m["role"] == "owner" for m in members
        )
        purge_home = not others and bool(
            own or former_owner or household["created_by_user_id"] == actor
        )
        counts = {
            t: c.execute(
                text(
                    f"SELECT count(*) FROM {t} WHERE household_id=:home AND created_by_user_id=:actor"
                ),
                params,
            ).scalar_one()
            for t in CONTENT_TABLES
        }
        affected = c.execute(
            text("""SELECT count(DISTINCT r.id) FROM household_recipes r
            JOIN household_recipe_ingredients i ON i.recipe_id=r.id AND i.household_id=r.household_id
            JOIN catalog_items item ON item.id=i.catalog_item_id
            WHERE r.household_id=:home AND r.created_by_user_id IS DISTINCT FROM CAST(:actor AS uuid)
                AND item.created_by_user_id=:actor"""),
            params,
        ).scalar_one()
        dependency_counts = (
            c.execute(
                text("""SELECT
            (SELECT count(*) FROM household_meal_plan_entries p JOIN household_recipes r ON r.id=p.recipe_id
              WHERE p.household_id=:home AND r.created_by_user_id=:actor) AS dependent_meals,
            (SELECT count(*) FROM shopping_list_items s JOIN catalog_items i ON i.id=s.catalog_item_id
              WHERE s.household_id=:home AND i.created_by_user_id=:actor) AS dependent_shopping"""),
                params,
            )
            .mappings()
            .one()
        )
        total_counts = {
            t: c.execute(
                text(f"SELECT count(*) FROM {t} WHERE household_id=:home"), params
            ).scalar_one()
            for t in CONTENT_TABLES
        }
        # Never reveal current household names or membership after the actor has left.
        visible = bool(own)
        homes.append(
            {
                "id": home,
                "name": household["name"] if visible else "Former household",
                "is_active_member": visible,
                "delete_household": purge_home,
                "requires_successor": bool(
                    own
                    and own["role"] == "owner"
                    and others
                    and not any(m["role"] == "owner" for m in others)
                ),
                "successors": [
                    {"id": m["id"], "name": m["display_name"]} for m in others
                ]
                if own and own["role"] == "owner"
                else [],
                "contributions": counts,
                "affected_recipes": affected,
                **dict(dependency_counts),
                "household_totals": total_counts if visible and not others else None,
            }
        )
        graph = {"household": dict(household), "members": [dict(m) for m in members]}
        for table in SNAPSHOT_TABLES:
            graph[table] = c.execute(
                text(
                    f"SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),'[]'::jsonb) FROM {table} t WHERE household_id=:home"
                ),
                params,
            ).scalar_one()
        private_graph.append(graph)
    fingerprint = digest(
        "preview:"
        + json.dumps(private_graph, sort_keys=True, default=str, separators=(",", ":"))
    )
    return homes, fingerprint


def _receipt(request_id, fingerprint):
    return digest(f"receipt:{request_id}:{fingerprint}")


def preview(identity: CurrentIdentity, engine=None):
    key()
    with (engine or get_engine()).begin() as c:
        if not schema_ready(c):
            raise problem(
                "ACCOUNT_DELETION_UNAVAILABLE",
                "Account deletion is not available on this server yet.",
                503,
            )
        limit(c, "preview", identity.subject, 12)
        assert_not_deleted(c, identity)
        user = _user(c, identity)
        homes, fingerprint = _snapshot(c, user)
    request_id = str(uuid4())
    timestamp = int(datetime.now(UTC).timestamp())
    body = base64.urlsafe_b64encode(
        json.dumps(
            {"id": request_id, "at": timestamp, "graph": fingerprint},
            separators=(",", ":"),
        ).encode()
    ).decode()
    signature = digest(f"preview-token:{subject_digest(identity)}:{body}")
    return {
        "request_id": request_id,
        "actor_id": user["id"],
        "email": user["normalized_email"],
        "households": homes,
        "preview_token": f"{body}.{signature}",
        "status_receipt": _receipt(request_id, subject_digest(identity)),
    }


def require_recent(identity):
    require_isolated_test_subject(identity.subject)
    ages = identity.factor_verification_age
    try:
        profile = get_clerk_client().users.get(
            user_id=identity.subject, timeout_ms=10000, retries=None
        )
    except (
        ClerkBaseError,
        httpx.RequestError,
        TimeoutError,
        OSError,
        RuntimeError,
        ValueError,
    ):
        raise problem(
            "ACCOUNT_VERIFICATION_UNAVAILABLE",
            "We couldn’t verify your account. Please try again.",
            503,
        ) from None
    second = bool(getattr(profile, "two_factor_enabled", False))
    index = 1 if second else 0
    if (
        not identity.session_id
        or ages is None
        or len(ages) != 2
        or not 0 <= ages[index] <= 10
    ):
        raise problem(
            "ACCOUNT_REVERIFICATION_REQUIRED",
            "Verify your identity before deleting your account.",
            403,
            level="second_factor" if second else "first_factor",
        )


def require_provider_absent(identity):
    """Privileged offline remediation only; never a request-body option."""
    require_isolated_test_subject(identity.subject)
    try:
        get_clerk_client().users.get(
            user_id=identity.subject, timeout_ms=10000, retries=None
        )
    except ClerkBaseError as reason:
        errors = getattr(getattr(reason, "data", None), "errors", []) or []
        if reason.status_code == 404 and any(
            e.code in {"resource_not_found", "user_not_found"} for e in errors
        ):
            return
        raise problem(
            "ACCOUNT_VERIFICATION_UNAVAILABLE",
            "Provider absence could not be verified.",
            503,
        ) from None
    raise problem(
        "ACCOUNT_VERIFICATION_REQUIRED",
        "This identity is active. Use the authenticated self-service flow.",
        403,
    )


def _parse_preview(identity, token, request_id):
    try:
        body, signature = token.split(".")
        expected = digest(f"preview-token:{subject_digest(identity)}:{body}")
        if not hmac.compare_digest(signature, expected):
            raise ValueError()
        payload = json.loads(base64.urlsafe_b64decode(body))
        age = int(datetime.now(UTC).timestamp()) - payload["at"]
        if payload["id"] != request_id or not 0 <= age <= 900:
            raise ValueError()
        return payload["graph"]
    except (ValueError, KeyError, TypeError):
        raise problem(
            "ACCOUNT_DELETION_REVIEW_CHANGED",
            "Refresh and review your account deletion choices again.",
        ) from None


def _ids(c, table, home, actor):
    return list(
        c.execute(
            text(
                f"SELECT id::text FROM {table} WHERE household_id=:home AND created_by_user_id=:actor"
            ),
            {"home": home, "actor": actor},
        ).scalars()
    )


def _delete_content(c, home, actor):
    p = {"home": home, "actor": actor}
    p["catalog"] = _ids(c, "catalog_items", home, actor)
    p["recipes"] = _ids(c, "household_recipes", home, actor)
    c.execute(
        text("""UPDATE household_recipes r SET needs_review=true,edit_revision=edit_revision+1,updated_at=CURRENT_TIMESTAMP
        WHERE household_id=:home AND id<>ALL(CAST(:recipes AS uuid[])) AND EXISTS(
          SELECT 1 FROM household_recipe_ingredients i WHERE i.household_id=:home AND i.recipe_id=r.id
            AND i.catalog_item_id=ANY(CAST(:catalog AS uuid[])))"""),
        p,
    )
    c.execute(
        text("""DELETE FROM household_meal_plan_entries WHERE household_id=:home AND
        (created_by_user_id=:actor OR recipe_id=ANY(CAST(:recipes AS uuid[])))"""),
        p,
    )
    c.execute(
        text("""DELETE FROM shopping_list_items WHERE household_id=:home AND
        (created_by_user_id=:actor OR catalog_item_id=ANY(CAST(:catalog AS uuid[])))"""),
        p,
    )
    c.execute(
        text("""DELETE FROM household_recipe_ingredients WHERE household_id=:home AND
        (recipe_id=ANY(CAST(:recipes AS uuid[])) OR catalog_item_id=ANY(CAST(:catalog AS uuid[])))"""),
        p,
    )
    for table in (
        "household_recipe_steps",
        "household_recipe_sections",
        "household_recipes",
    ):
        field = "id" if table == "household_recipes" else "recipe_id"
        c.execute(
            text(
                f"DELETE FROM {table} WHERE household_id=:home AND {field}=ANY(CAST(:recipes AS uuid[]))"
            ),
            p,
        )
    c.execute(
        text(
            "DELETE FROM catalog_items WHERE household_id=:home AND id=ANY(CAST(:catalog AS uuid[]))"
        ),
        p,
    )


def _purge_home(c, home):
    # All identifiers are internal allowlists; widget_operations has no household column.
    c.execute(
        text(
            "DELETE FROM widget_operations WHERE device_id IN (SELECT id FROM widget_devices WHERE household_id=:home)"
        ),
        {"home": home},
    )
    for table in HOME_TABLES[1:]:
        c.execute(text(f"DELETE FROM {table} WHERE household_id=:home"), {"home": home})
    c.execute(text("DELETE FROM households WHERE id=:home"), {"home": home})


def _reset_calendar(c, home, actor, successor):
    c.execute(
        text("""UPDATE household_calendar_integrations cal SET
        manager_membership_id=COALESCE(CAST(:successor AS uuid),(SELECT m.id FROM household_members m
            WHERE m.household_id=:home AND m.user_id<>:actor AND m.role='owner' AND m.removed_at IS NULL ORDER BY m.joined_at,m.id LIMIT 1)),
        enabled=false,revision=revision+1,binding_id=gen_random_uuid(),writer_digest=NULL,writer_id=NULL,writer_label=NULL,
        run_id=NULL,run_revision=NULL,run_cleanup=false,run_deadline=NULL,last_success_at=NULL,
        exported_source_ids='{}',scan_start=NULL,scan_end=NULL,updated_at=CURRENT_TIMESTAMP
        WHERE household_id=:home AND manager_membership_id IN(SELECT id FROM household_members WHERE user_id=:actor)"""),
        {"home": home, "actor": actor, "successor": successor},
    )


def _erase_app_data(c, user, current, decisions):
    actor = user["id"]
    for home in current:
        decision = decisions[home["id"]]
        if home["delete_household"]:
            _purge_home(c, home["id"])
            continue
        successor = decision.get("successor_membership_id")
        if successor:
            c.execute(
                text(
                    "UPDATE household_members SET role='owner',permissions_revision=permissions_revision+1 WHERE id=:id"
                ),
                {"id": successor},
            )
        _reset_calendar(c, home["id"], actor, successor)
        if not decision.get("handoff"):
            _delete_content(c, home["id"], actor)
    # Remove source-request links before deleting the old creator's private request history.
    c.execute(
        text("""UPDATE shopping_list_items s SET meal_plan_request_id=NULL,meal_plan_need_key=NULL
        WHERE EXISTS(SELECT 1 FROM shopping_list_meal_plan_requests r WHERE r.household_id=s.household_id
            AND r.request_id=s.meal_plan_request_id AND r.created_by_user_id=:actor)"""),
        {"actor": actor},
    )
    c.execute(
        text(
            "DELETE FROM shopping_list_meal_plan_requests WHERE created_by_user_id=:actor"
        ),
        {"actor": actor},
    )
    c.execute(
        text("DELETE FROM household_invitations WHERE normalized_email=:email"),
        {"email": user["normalized_email"]},
    )
    c.execute(
        text("""UPDATE household_invitations SET status='revoked',revoked_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP
        WHERE created_by_user_id=:actor AND status='pending'"""),
        {"actor": actor},
    )
    c.execute(text("DELETE FROM widget_devices WHERE user_id=:actor"), {"actor": actor})
    c.execute(
        text("DELETE FROM household_members WHERE user_id=:actor"), {"actor": actor}
    )
    # ON DELETE SET NULL preserves only explicitly handed-off content and other people's records.
    c.execute(text("DELETE FROM users WHERE id=:actor"), {"actor": actor})


def confirm(
    identity: CurrentIdentity,
    request_id,
    preview_token,
    choices,
    acknowledged,
    engine=None,
    *,
    missing_provider=False,
):
    key()
    engine = engine or get_engine()
    fingerprint = subject_digest(identity)
    receipt = _receipt(request_id, fingerprint)
    with engine.begin() as c:
        if not schema_ready(c):
            raise problem(
                "ACCOUNT_DELETION_UNAVAILABLE",
                "Account deletion is not available on this server yet.",
                503,
            )
        existing = c.execute(
            text("SELECT id::text FROM account_deletions WHERE subject_digest=:digest"),
            {"digest": fingerprint},
        ).scalar_one_or_none()
        if existing:
            if existing != request_id:
                raise problem(
                    "ACCOUNT_DELETED", "Account deletion has already started.", 403
                )
            return status(receipt, engine=engine)
    with engine.begin() as c:
        limit(c, "confirm", identity.subject, 5)
    if not acknowledged:
        raise problem(
            "ACCOUNT_DELETION_CONFIRMATION_REQUIRED",
            "Confirm that you understand account deletion.",
            400,
        )
    try:
        if missing_provider:
            require_provider_absent(identity)
        else:
            require_recent(identity)
    except HTTPException:
        # The first accepted request may already have deleted the provider identity.
        with engine.connect() as c:
            prior = (
                c.execute(
                    text(
                        "SELECT id::text,state,created_at,completed_at FROM account_deletions WHERE subject_digest=:digest"
                    ),
                    {"digest": fingerprint},
                )
                .mappings()
                .one_or_none()
            )
        if prior and prior["id"] == request_id:
            with engine.connect() as c:
                return history.public_state(c, prior)
        raise
    expected = _parse_preview(identity, preview_token, request_id)
    with engine.begin() as c:
        c.execute(text("SET LOCAL lock_timeout='10s'"))
        c.execute(
            text("SELECT pg_advisory_xact_lock(hashtextextended(:digest,0))"),
            {"digest": fingerprint},
        )
        existing = (
            c.execute(
                text(
                    "SELECT id::text,state,created_at,completed_at FROM account_deletions WHERE subject_digest=:digest"
                ),
                {"digest": fingerprint},
            )
            .mappings()
            .one_or_none()
        )
        if existing:
            if existing["id"] != request_id:
                raise problem(
                    "ACCOUNT_DELETED", "Account deletion has already started.", 403
                )
            return history.public_state(c, existing)
        # Do not lock the user before household locks: existing mutations lock the household first.
        user = _user(c, identity)
        homes = _home_ids(c, user)
        for home in homes:
            c.execute(
                text("SELECT id FROM households WHERE id=:home FOR UPDATE"),
                {"home": home},
            )
        user = _user(c, identity, lock=True)
        current, graph = _snapshot(c, user)
        if graph != expected:
            raise problem(
                "ACCOUNT_DELETION_REVIEW_CHANGED",
                "Your household data changed. Refresh and review the impact again.",
            )
        decisions = {row["household_id"]: row for row in choices}
        if len(decisions) != len(choices) or set(decisions) != {
            h["id"] for h in current
        }:
            raise problem(
                "ACCOUNT_DELETION_REVIEW_CHANGED",
                "Review every household before continuing.",
            )
        for home in current:
            decision = decisions[home["id"]]
            successor = decision.get("successor_membership_id")
            if home["requires_successor"] and successor not in {
                m["id"] for m in home["successors"]
            }:
                raise problem(
                    "ACCOUNT_DELETION_SUCCESSOR_REQUIRED",
                    "Choose the next owner for each shared household.",
                    400,
                )
            if successor and not home["requires_successor"]:
                raise problem(
                    "ACCOUNT_DELETION_REVIEW_CHANGED",
                    "Refresh the household ownership choices.",
                )
            if home["delete_household"] and not decision.get(
                "delete_household_acknowledged"
            ):
                raise problem(
                    "ACCOUNT_DELETION_CONFIRMATION_REQUIRED",
                    "Confirm deletion of households with no remaining members.",
                    400,
                )
        publication_ready = c.execute(
            text("SELECT to_regclass('account_deletion_publications') IS NOT NULL")
        ).scalar_one()
        if not publication_ready:
            raise problem(
                "ACCOUNT_DELETION_UNAVAILABLE",
                "Account deletion is temporarily unavailable. Please try again later.",
                503,
            )
        row = (
            c.execute(
                text("""INSERT INTO account_deletions(id,subject_digest,provider_subject,status_digest,replay_manifest)
            VALUES(:id,:subject,:provider,:receipt,CAST(:manifest AS jsonb))
            RETURNING id::text,subject_digest,provider_subject,status_digest,replay_manifest,
            state,created_at,completed_at"""),
                {
                    "id": request_id,
                    "subject": fingerprint,
                    "provider": identity.subject,
                    "receipt": digest("status:" + receipt),
                    "manifest": json.dumps(
                        {"actor_id": user["id"], "choices": choices}
                    ),
                },
            )
            .mappings()
            .one()
        )
        try:
            authority = history.backend(engine)
            history.prepare(c, row, authority)
        except Exception:  # noqa: BLE001 - bound all encryption/provider errors
            raise problem(
                "ACCOUNT_DELETION_RECOVERY_UNAVAILABLE",
                "We couldn’t start account deletion safely. Please try again later.",
                503,
            ) from None
        _erase_app_data(c, user, current, decisions)
    process_job(request_id, engine=engine)
    return status(receipt, engine=engine)


def status(receipt, *, engine=None):
    if not isinstance(receipt, str) or len(receipt) != 64:
        raise problem(
            "ACCOUNT_DELETION_RECEIPT_INVALID",
            "This deletion status link has expired.",
            404,
        )
    with (engine or get_engine()).begin() as c:
        if not schema_ready(c):
            raise problem(
                "ACCOUNT_DELETION_UNAVAILABLE",
                "Account deletion is not available on this server yet.",
                503,
            )
        limit(c, "status", receipt, 60)
        row = (
            c.execute(
                text("""SELECT id::text,state,created_at,completed_at FROM account_deletions
            WHERE status_digest=:digest AND created_at>CURRENT_TIMESTAMP-INTERVAL '30 days'"""),
                {"digest": digest("status:" + receipt)},
            )
            .mappings()
            .one_or_none()
        )
        if row is None:
            raise problem(
                "ACCOUNT_DELETION_RECEIPT_INVALID",
                "This deletion status link has expired.",
                404,
            )
        return history.public_state(c, row)


def process_job(job_id, *, engine=None):
    engine = engine or get_engine()
    if not history.synchronize(engine, job_id):
        return
    with engine.begin() as c:
        row = (
            c.execute(
                text("""UPDATE account_deletions SET lease_until=clock_timestamp()+INTERVAL '90 seconds',attempts=attempts+1
            WHERE id=:id AND state='pending' AND (lease_until IS NULL OR lease_until<clock_timestamp())
            RETURNING provider_subject,attempts"""),
                {"id": job_id},
            )
            .mappings()
            .one_or_none()
        )
    if not row:
        history.synchronize(engine, job_id)
        return
    failure = None
    try:
        require_isolated_test_subject(row["provider_subject"])
        get_clerk_client().users.delete(
            user_id=row["provider_subject"], timeout_ms=10000, retries=None
        )
    except (
        HTTPException,
        ClerkBaseError,
        httpx.RequestError,
        TimeoutError,
        OSError,
        RuntimeError,
        ValueError,
    ) as reason:
        # Only a Clerk structured resource-not-found response counts as already deleted.
        response_code = getattr(reason, "status_code", None)
        errors = getattr(getattr(reason, "data", None), "errors", []) or []
        missing = response_code == 404 and any(
            getattr(e, "code", None) in {"resource_not_found", "user_not_found"}
            for e in errors
        )
        if not missing:
            failure = (
                "provider_rate_limit"
                if response_code == 429
                else "provider_unavailable"
                if response_code is None or response_code >= 500
                else "provider_rejected"
            )
    with engine.begin() as c:
        if failure:
            c.execute(
                text("""UPDATE account_deletions SET lease_until=NULL,last_error=:error,
                next_attempt_at=clock_timestamp()+make_interval(secs=>:delay) WHERE id=:id AND state='pending'"""),
                {
                    "id": job_id,
                    "error": failure,
                    "delay": min(3600, 15 * (2 ** min(row["attempts"], 8))),
                },
            )
        else:
            c.execute(
                text("""UPDATE account_deletions SET state='completed',provider_subject=NULL,completed_at=clock_timestamp(),
                lease_until=NULL,last_error=NULL WHERE id=:id AND state='pending'"""),
                {"id": job_id},
            )
    if not failure:
        history.synchronize(engine, job_id)


def run_pending(engine=None, maximum=50):
    engine = engine or get_engine()
    key()
    with engine.connect() as c:
        history.require_schema(c)
        ids = list(
            c.execute(
                text("""SELECT d.id::text FROM account_deletions d
            JOIN account_deletion_publications p ON p.deletion_id=d.id
            WHERE (d.state='pending' OR p.phase<>'completed')
            AND p.next_attempt_at<=clock_timestamp() AND d.next_attempt_at<=clock_timestamp()
            AND (d.lease_until IS NULL OR d.lease_until<clock_timestamp())
            ORDER BY p.next_attempt_at,d.next_attempt_at LIMIT :maximum"""),
                {"maximum": maximum},
            ).scalars()
        )
    for identifier in ids:
        process_job(identifier, engine=engine)
    try:
        recovery = {"available": True, **history.backend(engine).health()}
    except Exception:  # noqa: BLE001 - bounded private status only
        recovery = {"available": False}
    with engine.begin() as c:
        # Expiry must account for independent authority and every retained snapshot.
        # Never purge replay instructions on an unreviewed age-only schedule.
        c.execute(
            text(
                "DELETE FROM account_deletion_rate_limits WHERE bucket<EXTRACT(EPOCH FROM clock_timestamp())/60-120"
            )
        )
        return {
            "attempted": len(ids),
            "recovery": recovery,
            "overdue": c.execute(
                text(
                    "SELECT count(*) FROM account_deletions d LEFT JOIN account_deletion_publications p ON p.deletion_id=d.id WHERE (d.state='pending' OR p.phase IS DISTINCT FROM 'completed') AND d.created_at<clock_timestamp()-INTERVAL '24 hours'"
                )
            ).scalar_one(),
        }


if __name__ == "__main__":
    print(json.dumps(run_pending()))
