import sqlalchemy as sa

from alembic import op

revision = "0024"
down_revision = "0023"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "market_reports",
        sa.Column("source", sa.Text, nullable=False, server_default=sa.text("'site'")),
    )
    op.create_check_constraint(
        "ck_market_reports_source", "market_reports", "source IN ('site', 'bot')"
    )
    op.create_index("ix_market_reports_created_at", "market_reports", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_market_reports_created_at", table_name="market_reports")
    op.drop_constraint("ck_market_reports_source", "market_reports", type_="check")
    op.drop_column("market_reports", "source")
