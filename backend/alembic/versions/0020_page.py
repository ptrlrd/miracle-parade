from alembic import op

revision = "0020"
down_revision = "0019"
branch_labels = None
depends_on = None

BEFORE = (
    "'neighbor','critter','crop','forage','furniture','clothing','recipe','planetoid',"
    "'currency','shop','banner','furniture-set','outfit-set','item','islet','guide'"
)


def upgrade() -> None:
    op.drop_constraint("ck_entities_kind", "entities", type_="check")
    op.create_check_constraint("ck_entities_kind", "entities", f"kind in ({BEFORE},'page')")


def downgrade() -> None:
    op.execute("delete from entities where kind = 'page'")
    op.drop_constraint("ck_entities_kind", "entities", type_="check")
    op.create_check_constraint("ck_entities_kind", "entities", f"kind in ({BEFORE})")
