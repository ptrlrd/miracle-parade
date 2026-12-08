from alembic import op

revision = "0016"
down_revision = "0015"
branch_labels = None
depends_on = None

BEFORE = (
    "'neighbor','critter','crop','forage','furniture','clothing',"
    "'recipe','planetoid','currency','shop','guide'"
)


def upgrade() -> None:
    op.drop_constraint("ck_entities_kind", "entities", type_="check")
    op.create_check_constraint("ck_entities_kind", "entities", f"kind in ({BEFORE},'banner')")


def downgrade() -> None:
    op.execute("delete from entities where kind = 'banner'")
    op.drop_constraint("ck_entities_kind", "entities", type_="check")
    op.create_check_constraint("ck_entities_kind", "entities", f"kind in ({BEFORE})")
