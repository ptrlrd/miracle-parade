import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0022"
down_revision = "0021"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "market_history",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("server", sa.Text, nullable=False),
        sa.Column("kind", sa.Text, nullable=False),
        sa.Column("item", sa.Text, nullable=False),
        sa.Column("price", sa.Integer, nullable=True),
        sa.Column("window_start", sa.DateTime(timezone=True), nullable=False),
        sa.Column("planet_hash", sa.Text, nullable=False),
        sa.Column("observed_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint(
            "server",
            "kind",
            "item",
            "window_start",
            "planet_hash",
            name="uq_market_history_sighting",
        ),
        sa.CheckConstraint("kind in ('crop', 'shop')", name="ck_market_history_kind"),
    )
    op.create_index(
        "ix_market_history_item", "market_history", ["server", "kind", "item", "window_start"]
    )
    op.create_index("ix_market_history_observed", "market_history", ["observed_at"])


def downgrade() -> None:
    op.drop_index("ix_market_history_observed", table_name="market_history")
    op.drop_index("ix_market_history_item", table_name="market_history")
    op.drop_table("market_history")
