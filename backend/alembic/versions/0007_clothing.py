from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None

BEFORE = "'neighbor','critter','crop','forage','furniture','recipe','planetoid','guide'"


def upgrade() -> None:
    op.drop_constraint("ck_entities_kind", "entities", type_="check")
    op.create_check_constraint("ck_entities_kind", "entities", f"kind in ({BEFORE},'clothing')")


def downgrade() -> None:
    op.execute("delete from entities where kind = 'clothing'")
    op.drop_constraint("ck_entities_kind", "entities", type_="check")
    op.create_check_constraint("ck_entities_kind", "entities", f"kind in ({BEFORE})")
