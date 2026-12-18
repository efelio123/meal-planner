"""Join Store Sections with the development deletion history branch."""

revision = "merge_store_sections"
down_revision = ("family_store_sections", "deletion_history")
branch_labels = None
depends_on = None


def upgrade():
    pass


def downgrade():
    pass
