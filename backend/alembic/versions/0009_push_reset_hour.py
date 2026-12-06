import sqlalchemy as sa

from alembic import op

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "push_subscriptions",
        sa.Column("reset_hour", sa.Integer, nullable=False, server_default="11"),
    )


def downgrade() -> None:
    op.drop_column("push_subscriptions", "reset_hour")
