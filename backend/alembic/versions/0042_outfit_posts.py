import sqlalchemy as sa

from alembic import op

revision = "0042"
down_revision = "0041"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "blueprints",
        sa.Column("kind", sa.Text, nullable=False, server_default=sa.text("'blueprint'")),
    )
    op.add_column(
        "blueprints",
        sa.Column("look", sa.Text, nullable=False, server_default=sa.text("''")),
    )
    op.create_check_constraint(
        "ck_blueprints_kind", "blueprints", "kind IN ('blueprint', 'outfit')"
    )
    op.create_index("ix_blueprints_kind_listing", "blueprints", ["kind", "hidden", "created_at"])


def downgrade() -> None:
    op.drop_index("ix_blueprints_kind_listing", "blueprints")
    op.drop_constraint("ck_blueprints_kind", "blueprints", type_="check")
    op.drop_column("blueprints", "look")
    op.drop_column("blueprints", "kind")
