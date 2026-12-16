import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

from alembic import op

revision = "0040"
down_revision = "0039"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "planet_lookups",
        sa.Column("id", sa.Integer, primary_key=True, autoincrement=True),
        sa.Column("code", sa.Text, nullable=False),
        sa.Column("server", sa.Text, nullable=False),
        sa.Column("status", sa.Text, nullable=False),
        sa.Column("why", sa.Text, nullable=True),
        sa.Column("attempts", sa.Integer, nullable=False, server_default=sa.text("0")),
        sa.Column(
            "user_id",
            UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=True,
        ),
        sa.Column("token_hash", sa.Text, nullable=True),
        sa.Column("owner_ref_hash", sa.Text, nullable=True),
        sa.Column(
            "listing_id",
            UUID(as_uuid=True),
            sa.ForeignKey("market_listings.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("queued_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("handed_out_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("owner_uid", sa.BigInteger, nullable=True),
        sa.Column("fetched_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "num_nonnulls(user_id, token_hash, owner_ref_hash) = 1",
            name="ck_planet_lookups_one_owner",
        ),
        sa.CheckConstraint(
            "status IN ('queued', 'running', 'ok', 'failed')", name="ck_planet_lookups_status"
        ),
    )
    op.create_index("ix_planet_lookups_queue", "planet_lookups", ["status", "queued_at", "id"])
    op.create_index("ix_planet_lookups_code", "planet_lookups", ["code", "created_at"])
    op.create_index("ix_planet_lookups_user_id", "planet_lookups", ["user_id"])
    op.add_column("market_listings", sa.Column("owner_uid", sa.BigInteger, nullable=True))
    op.add_column(
        "market_listings", sa.Column("fetched_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.create_table(
        "planet_lookup_pause",
        sa.Column("id", sa.Integer, primary_key=True, autoincrement=False),
        sa.Column("until", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("planet_lookup_pause")
    op.drop_column("market_listings", "fetched_at")
    op.drop_column("market_listings", "owner_uid")
    op.drop_index("ix_planet_lookups_user_id", table_name="planet_lookups")
    op.drop_index("ix_planet_lookups_code", table_name="planet_lookups")
    op.drop_index("ix_planet_lookups_queue", table_name="planet_lookups")
    op.drop_table("planet_lookups")
