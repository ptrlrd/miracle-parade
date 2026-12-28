import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0058"
down_revision = "0057"
branch_labels = None
depends_on = None


def moment(name: str, nullable: bool = True) -> sa.Column:
    return sa.Column(name, sa.DateTime(timezone=True), nullable=nullable)


def switch(name: str) -> sa.Column:
    return sa.Column(name, sa.Boolean, nullable=False, server_default=sa.text("false"))


def owner_columns() -> list[sa.Column]:
    return [
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=True,
            unique=True,
        ),
        sa.Column("token_hash", sa.Text, nullable=True, unique=True),
        sa.Column("owner_ref_hash", sa.Text, nullable=True, unique=True),
        sa.Column(
            "linked_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("star_code", sa.Text, nullable=False),
        sa.Column("server", sa.Text, nullable=False),
        sa.Column("name", sa.Text, nullable=False, server_default=sa.text("''")),
    ]


def one_owner(table: str) -> sa.CheckConstraint:
    return sa.CheckConstraint(
        "num_nonnulls(user_id, token_hash, owner_ref_hash) = 1", name=f"ck_{table}_one_owner"
    )


def upgrade() -> None:
    op.add_column("market_listings", moment("scanned_at"))
    op.add_column("market_listings", moment("crops_until"))
    op.add_column("market_listings", moment("stock_until"))
    op.add_column("market_listings", sa.Column("stock_count", sa.Integer, nullable=True))
    op.add_column("market_listings", moment("shop_saved_at"))
    op.create_table(
        "planet_scans",
        *owner_columns(),
        sa.Column("state", sa.Text, nullable=False),
        switch("keep"),
        switch("automatic"),
        sa.Column("job_id", sa.BigInteger, nullable=True),
        switch("resent"),
        sa.Column("position", sa.Integer, nullable=True),
        sa.Column("wait_seconds", sa.Integer, nullable=True),
        switch("paused"),
        sa.Column("reason", sa.Text, nullable=True),
        switch("dismissed"),
        moment("started_at", nullable=False),
        moment("checked_at"),
        moment("answered_at"),
        moment("finished_at"),
        moment("retry_at"),
        one_owner("planet_scans"),
    )
    op.create_index("ix_planet_scans_state", "planet_scans", ["state", "checked_at"])
    op.create_table(
        "planet_keeps",
        *owner_columns(),
        sa.Column("misses", sa.Integer, nullable=False, server_default=sa.text("0")),
        moment("kept_since", nullable=False),
        moment("until", nullable=False),
        moment("next_at", nullable=False),
        moment("ended_at"),
        one_owner("planet_keeps"),
    )
    op.create_index("ix_planet_keeps_next", "planet_keeps", ["next_at"])
    op.create_table(
        "planet_keep_flags",
        sa.Column("star_code", sa.Text, primary_key=True),
        sa.Column(
            "set_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        switch("asked_on"),
        switch("confirmed"),
        sa.Column("tries", sa.Integer, nullable=False, server_default=sa.text("0")),
        moment("next_at", nullable=False),
    )
    op.create_table(
        "planet_scan_pauses",
        sa.Column("key_mark", sa.Text, primary_key=True),
        moment("until", nullable=False),
    )


def downgrade() -> None:
    op.drop_table("planet_scan_pauses")
    op.drop_table("planet_keep_flags")
    op.drop_index("ix_planet_keeps_next", table_name="planet_keeps")
    op.drop_table("planet_keeps")
    op.drop_index("ix_planet_scans_state", table_name="planet_scans")
    op.drop_table("planet_scans")
    op.drop_column("market_listings", "shop_saved_at")
    op.drop_column("market_listings", "stock_count")
    op.drop_column("market_listings", "stock_until")
    op.drop_column("market_listings", "crops_until")
    op.drop_column("market_listings", "scanned_at")
