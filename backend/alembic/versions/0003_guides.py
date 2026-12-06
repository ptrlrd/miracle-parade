from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None

GAME_KINDS = "'neighbor','critter','crop','forage','furniture','recipe','planetoid'"


def upgrade() -> None:
    op.drop_constraint("ck_entities_kind", "entities", type_="check")
    op.create_check_constraint("ck_entities_kind", "entities", f"kind in ({GAME_KINDS},'guide')")


def downgrade() -> None:
    op.execute("delete from entities where kind = 'guide'")
    op.drop_constraint("ck_entities_kind", "entities", type_="check")
    op.create_check_constraint("ck_entities_kind", "entities", f"kind in ({GAME_KINDS})")
