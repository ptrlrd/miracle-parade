from alembic import op

revision = "0014"
down_revision = "0013"
branch_labels = None
depends_on = None

BEFORE = "'neighbor','critter','crop','forage','furniture','clothing','recipe','planetoid','guide'"


def upgrade() -> None:
    op.drop_constraint("ck_entities_kind", "entities", type_="check")
    op.create_check_constraint("ck_entities_kind", "entities", f"kind in ({BEFORE},'currency')")


def downgrade() -> None:
    op.execute("delete from entities where kind = 'currency'")
    op.drop_constraint("ck_entities_kind", "entities", type_="check")
    op.create_check_constraint("ck_entities_kind", "entities", f"kind in ({BEFORE})")
