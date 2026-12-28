import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0059"
down_revision = "0058"
branch_labels = None
depends_on = None


def moment(name: str, nullable: bool = True) -> sa.Column:
    return sa.Column(name, sa.DateTime(timezone=True), nullable=nullable)


def rows(name: str) -> sa.Column:
    return sa.Column(name, postgresql.JSONB, nullable=False, server_default=sa.text("'[]'::jsonb"))


def upgrade() -> None:
    op.create_table(
        "partner_markets",
        sa.Column("server", sa.Text, primary_key=True),
        rows("planets"),
        moment("planets_checked_at"),
        moment("planets_until"),
        rows("stock"),
        sa.Column("stock_planets", sa.Integer, nullable=False, server_default=sa.text("0")),
        moment("stock_checked_at"),
        moment("stock_until"),
        moment("asked_at"),
    )
    op.create_table(
        "partner_sellers",
        sa.Column("server", sa.Text, primary_key=True),
        sa.Column("item_number", sa.BigInteger, primary_key=True, autoincrement=False),
        rows("sellers"),
        moment("checked_at", nullable=False),
        moment("until", nullable=False),
    )


def downgrade() -> None:
    op.drop_table("partner_sellers")
    op.drop_table("partner_markets")
