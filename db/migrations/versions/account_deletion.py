"""Recoverable account erasure without cascading through family-owned content."""

from alembic import op
from sqlalchemy import text

revision = "account_deletion"
down_revision = "widget_devices"
branch_labels = None
depends_on = None

AUTHOR_COLUMNS = (
    ("households", "created_by_user_id"),
    ("household_invitations", "created_by_user_id"),
    ("catalog_items", "created_by_user_id"),
    ("household_recipes", "created_by_user_id"),
    ("household_meal_plan_entries", "created_by_user_id"),
    ("shopping_list_items", "created_by_user_id"),
    ("shopping_list_items", "checked_by_user_id"),
    ("shopping_list_meal_plan_requests", "created_by_user_id"),
)


def _foreign_key(table, column, action):
    # Identifiers come exclusively from this migration's static allowlist.
    constraints = (
        op.get_bind()
        .execute(
            text("""SELECT con.conname FROM pg_constraint con
        JOIN pg_attribute a ON a.attrelid=con.conrelid AND a.attnum=ANY(con.conkey)
        WHERE con.conrelid=CAST(:table AS regclass) AND con.contype='f'
          AND con.confrelid='users'::regclass AND a.attname=:column"""),
            {"table": table, "column": column},
        )
        .scalars()
        .all()
    )
    for name in constraints:
        op.drop_constraint(name, table, type_="foreignkey")
    op.execute(
        f"ALTER TABLE {table} ADD CONSTRAINT {table}_{column}_fkey FOREIGN KEY ({column}) REFERENCES users(id) ON DELETE {action}"
    )


def upgrade():
    for table, column in AUTHOR_COLUMNS:
        op.execute(f"ALTER TABLE {table} ALTER COLUMN {column} DROP NOT NULL")
        _foreign_key(table, column, "SET NULL")
    op.execute(
        "ALTER TABLE shopping_list_items DROP CONSTRAINT shopping_list_items_checked_audit_is_consistent"
    )
    op.execute("""ALTER TABLE shopping_list_items ADD CONSTRAINT shopping_list_items_checked_audit_is_consistent
        CHECK ((is_checked AND checked_at IS NOT NULL) OR (NOT is_checked AND checked_at IS NULL AND checked_by_user_id IS NULL))""")
    op.execute(
        "ALTER TABLE household_recipes ADD COLUMN needs_review boolean NOT NULL DEFAULT false"
    )
    op.execute("""CREATE TABLE account_deletions (
        id uuid PRIMARY KEY,
        subject_digest text NOT NULL UNIQUE,
        provider_subject text,
        status_digest text NOT NULL UNIQUE,
        replay_manifest jsonb NOT NULL,
        state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','completed')),
        created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        completed_at timestamptz,
        attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
        next_attempt_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        lease_until timestamptz,
        last_error text CHECK (last_error IN ('provider_unavailable','provider_rate_limit','provider_rejected')),
        CHECK ((state='pending' AND provider_subject IS NOT NULL AND completed_at IS NULL)
          OR (state='completed' AND provider_subject IS NULL AND completed_at IS NOT NULL))
    )""")
    op.execute(
        "CREATE INDEX account_deletions_pending ON account_deletions(next_attempt_at) WHERE state='pending'"
    )
    op.execute("""CREATE TABLE account_deletion_rate_limits (
        key_digest text NOT NULL, bucket bigint NOT NULL, hits integer NOT NULL CHECK(hits > 0),
        PRIMARY KEY(key_digest,bucket)
    )""")


def downgrade():
    c = op.get_bind()
    if c.execute(text("SELECT EXISTS(SELECT 1 FROM account_deletions)")).scalar_one():
        raise RuntimeError(
            "Account deletion records exist; a downgrade could restore deleted access."
        )
    if c.execute(
        text("SELECT EXISTS(SELECT 1 FROM household_recipes WHERE needs_review)")
    ).scalar_one():
        raise RuntimeError("Recipes require review; repair before downgrading.")
    originally_nullable = {
        ("catalog_items", "created_by_user_id"),
        ("shopping_list_items", "checked_by_user_id"),
    }
    for table, column in AUTHOR_COLUMNS:
        if (table, column) not in originally_nullable and c.execute(
            text(f"SELECT EXISTS(SELECT 1 FROM {table} WHERE {column} IS NULL)")
        ).scalar_one():
            raise RuntimeError(
                "Erased author attribution cannot be restored by a downgrade."
            )
    if c.execute(
        text(
            "SELECT EXISTS(SELECT 1 FROM shopping_list_items WHERE is_checked AND checked_by_user_id IS NULL)"
        )
    ).scalar_one():
        raise RuntimeError(
            "Erased checkoff attribution cannot be restored by a downgrade."
        )
    op.drop_table("account_deletion_rate_limits")
    op.drop_table("account_deletions")
    op.drop_column("household_recipes", "needs_review")
    op.execute(
        "ALTER TABLE shopping_list_items DROP CONSTRAINT shopping_list_items_checked_audit_is_consistent"
    )
    op.execute("""ALTER TABLE shopping_list_items ADD CONSTRAINT shopping_list_items_checked_audit_is_consistent CHECK (
        (is_checked AND checked_at IS NOT NULL AND checked_by_user_id IS NOT NULL)
        OR (NOT is_checked AND checked_at IS NULL AND checked_by_user_id IS NULL))""")
    for table, column in AUTHOR_COLUMNS:
        _foreign_key(table, column, "RESTRICT")
        if (table, column) not in originally_nullable:
            op.execute(f"ALTER TABLE {table} ALTER COLUMN {column} SET NOT NULL")
