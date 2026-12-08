from alembic import op

revision = "0017"
down_revision = "0016"
branch_labels = None
depends_on = None

BEFORE = (
    "'neighbor','critter','crop','forage','furniture','clothing',"
    "'recipe','planetoid','currency','shop','banner','guide'"
)


def upgrade() -> None:
    op.drop_constraint("ck_entities_kind", "entities", type_="check")
    op.create_check_constraint(
        "ck_entities_kind", "entities", f"kind in ({BEFORE},'furniture-set','outfit-set')"
    )


def downgrade() -> None:
    op.execute("delete from entities where kind in ('furniture-set','outfit-set')")
    op.drop_constraint("ck_entities_kind", "entities", type_="check")
    op.create_check_constraint("ck_entities_kind", "entities", f"kind in ({BEFORE})")
