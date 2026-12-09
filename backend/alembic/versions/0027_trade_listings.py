import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0027"
down_revision = "0026"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "trade_listings",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("kind", sa.Text, nullable=False),
        sa.Column("item", sa.Text, nullable=False),
        sa.Column("quantity", sa.Integer, nullable=False),
        sa.Column("price", sa.Integer, nullable=True),
        sa.Column("server", sa.Text, nullable=False),
        sa.Column("star_code", sa.Text, nullable=False),
        sa.Column("note", sa.Text, nullable=False, server_default=sa.text("''")),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column("saved_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("kind IN ('sell', 'wanted')", name="ck_trade_listings_kind"),
        sa.CheckConstraint("quantity > 0", name="ck_trade_listings_quantity"),
    )
    op.create_index("ix_trade_listings_board", "trade_listings", ["kind", "expires_at", "saved_at"])
    op.create_index("ix_trade_listings_owner", "trade_listings", ["user_id", "kind"])


def downgrade() -> None:
    op.drop_index("ix_trade_listings_owner", table_name="trade_listings")
    op.drop_index("ix_trade_listings_board", table_name="trade_listings")
    op.drop_table("trade_listings")
