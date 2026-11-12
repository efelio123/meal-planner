"""Separate confirmed erasure from independent recovery publication."""

from alembic import op
from sqlalchemy import text

revision = "deletion_history"
down_revision = "account_deletion"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""CREATE TABLE account_deletion_publications (
        deletion_id uuid PRIMARY KEY REFERENCES account_deletions(id) ON DELETE RESTRICT,
        phase text NOT NULL DEFAULT 'prepared'
            CHECK (phase IN ('prepared','accepted','completed')),
        attempts integer NOT NULL DEFAULT 0 CHECK (attempts>=0),
        next_attempt_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        confirmed_at timestamptz,
        last_error text CHECK (last_error='recovery_unavailable')
    )""")
    op.execute("""CREATE INDEX account_deletion_publications_pending
        ON account_deletion_publications(next_attempt_at) WHERE phase<>'completed'""")


def downgrade():
    if op.get_bind().execute(
        text("SELECT EXISTS(SELECT 1 FROM account_deletion_publications)")
    ).scalar_one():
        raise RuntimeError("Recovery publication records require explicit review.")
    op.drop_table("account_deletion_publications")
