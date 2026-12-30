import sqlalchemy as sa

from alembic import op

revision = "0060"
down_revision = "0059"
branch_labels = None
depends_on = None


def switch(name: str, default: str) -> sa.Column:
    return sa.Column(name, sa.Boolean, nullable=False, server_default=sa.text(default))


def upgrade() -> None:
    op.add_column("push_subscriptions", switch("wants_reset", "true"))
    op.add_column("push_subscriptions", switch("wants_market", "false"))


def downgrade() -> None:
    op.execute("DELETE FROM push_subscriptions WHERE NOT wants_reset")
    op.drop_column("push_subscriptions", "wants_market")
    op.drop_column("push_subscriptions", "wants_reset")
