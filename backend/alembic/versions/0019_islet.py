from alembic import op

revision = "0019"
down_revision = "0018"
branch_labels = None
depends_on = None

BEFORE = (
    "'neighbor','critter','crop','forage','furniture','clothing','recipe','planetoid',"
    "'currency','shop','banner','furniture-set','outfit-set','item','guide'"
)


def upgrade() -> None:
    op.drop_constraint("ck_entities_kind", "entities", type_="check")
    op.create_check_constraint("ck_entities_kind", "entities", f"kind in ({BEFORE},'islet')")


def downgrade() -> None:
    op.execute("delete from entities where kind = 'islet'")
    op.drop_constraint("ck_entities_kind", "entities", type_="check")
    op.create_check_constraint("ck_entities_kind", "entities", f"kind in ({BEFORE})")
