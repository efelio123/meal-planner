"""Household store sections for Catalog and Shopping."""
from alembic import op

revision = "family_store_sections"
down_revision = "widget_devices"
branch_labels = None
depends_on = None

_STARTERS = """(VALUES ('Produce'), ('Bakery & Bread'), ('Deli & Prepared Foods'),
    ('Meat & Poultry'), ('Seafood'), ('Dairy & Eggs'), ('Bulk Foods'),
    ('Pantry & Canned Goods'), ('Baking & Spices'), ('Breakfast & Cereal'),
    ('Snacks & Candy'), ('Beverages'), ('Frozen Foods'), ('Paper & Food Storage'),
    ('Cleaning & Laundry'), ('Health & Personal Care'), ('Baby'), ('Pet Supplies')) AS starter(name)"""


def upgrade():
    op.execute("""CREATE TABLE catalog_store_sections (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        household_id uuid NOT NULL REFERENCES households(id) ON DELETE CASCADE,
        name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
        normalized_name text GENERATED ALWAYS AS (lower(btrim(regexp_replace(name, '[[:space:]]+', ' ', 'g')))) STORED,
        UNIQUE (household_id, normalized_name), UNIQUE (household_id, id)
    )""")
    op.execute("""ALTER TABLE catalog_items ADD COLUMN store_section_id uuid,
        ADD FOREIGN KEY (household_id, store_section_id) REFERENCES catalog_store_sections(household_id, id)""")
    op.execute(f"""CREATE FUNCTION seed_store_sections(home uuid) RETURNS void LANGUAGE sql AS $$
        INSERT INTO catalog_store_sections (household_id, name)
        SELECT home, starter.name FROM {_STARTERS}
        ON CONFLICT (household_id, normalized_name) DO NOTHING
    $$""")
    op.execute("SELECT seed_store_sections(id) FROM households WHERE deleted_at IS NULL")


def downgrade():
    op.execute("DROP FUNCTION seed_store_sections(uuid)")
    op.drop_column("catalog_items", "store_section_id")
    op.drop_table("catalog_store_sections")
