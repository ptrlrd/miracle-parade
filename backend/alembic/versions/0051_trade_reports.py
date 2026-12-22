import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0051"
down_revision = "0050"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "trade_reports",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "listing_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("trade_listings.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("reason", sa.Text, nullable=False),
        sa.Column("note", sa.Text, nullable=False, server_default=sa.text("''")),
        sa.Column("reporter_hash", sa.Text, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("listing_id", "reporter_hash", name="uq_trade_reports_reporter"),
    )
    op.create_index("ix_trade_reports_listing_id", "trade_reports", ["listing_id"])
    op.create_index("ix_trade_reports_created_at", "trade_reports", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_trade_reports_created_at", table_name="trade_reports")
    op.drop_index("ix_trade_reports_listing_id", table_name="trade_reports")
    op.drop_table("trade_reports")
