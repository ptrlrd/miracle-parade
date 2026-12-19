import sqlalchemy as sa

from alembic import op

revision = "0047"
down_revision = "0046"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("passport_theme", sa.Text, nullable=False, server_default=sa.text("'classic'")),
    )


def downgrade() -> None:
    op.drop_column("users", "passport_theme")
