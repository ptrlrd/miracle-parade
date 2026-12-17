import sqlalchemy as sa

from alembic import op

revision = "0045"
down_revision = "0044"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("passport_shape", sa.Text, nullable=False, server_default=sa.text("'wide'")),
    )


def downgrade() -> None:
    op.drop_column("users", "passport_shape")
