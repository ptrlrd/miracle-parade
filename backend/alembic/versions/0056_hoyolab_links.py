import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0056"
down_revision = "0055"
branch_labels = None
depends_on = None


def _when(name: str, **kwargs) -> sa.Column:
    return sa.Column(name, sa.DateTime(timezone=True), **kwargs)


def _created_at() -> sa.Column:
    return _when("created_at", nullable=False, server_default=sa.func.now())


def _switch(name: str) -> sa.Column:
    return sa.Column(name, sa.Boolean(), nullable=False, server_default=sa.text("false"))


def _count(name: str) -> sa.Column:
    return sa.Column(name, sa.Integer(), nullable=False, server_default=sa.text("0"))


def _word(name: str, default: str) -> sa.Column:
    return sa.Column(name, sa.Text(), nullable=False, server_default=sa.text(f"'{default}'"))


def _link_key(**kwargs) -> sa.Column:
    return sa.Column(
        "user_id",
        postgresql.UUID(as_uuid=True),
        sa.ForeignKey("hoyolab_links.user_id", ondelete="CASCADE"),
        nullable=False,
        **kwargs,
    )


def upgrade() -> None:
    op.create_table(
        "hoyolab_usage",
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("day", sa.Date(), nullable=False),
        _count("calls_today"),
        _count("manual_today"),
        _count("codes_today"),
        _count("links_today"),
        _count("troubles_today"),
        _when("pause_exempt_until"),
    )

    op.create_table(
        "hoyolab_links",
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("game_uid", sa.Text()),
        sa.Column("region", sa.Text()),
        sa.Column("key_id", sa.Text(), nullable=False),
        sa.Column("secret", sa.LargeBinary(), nullable=False),
        _switch("has_redeem"),
        _word("checkin_status", "pending"),
        _word("redeem_status", "pending"),
        _count("checkin_fails"),
        _count("redeem_fails"),
        _count("checkin_unknowns"),
        _count("redeem_unknowns"),
        _when("paused_until"),
        _when("next_checkin_at"),
        sa.Column("last_checkin_day", sa.Date()),
        sa.Column("checkin_tried_day", sa.Date()),
        sa.Column("checkin_skipped_day", sa.Date()),
        _switch("auto_checkin"),
        _switch("auto_redeem"),
        _word("notify", "problems"),
        _word("source", "site"),
        sa.Column("consent_version", sa.Integer(), nullable=False),
        _when("consented_at", nullable=False),
        _when("excluded_since"),
        _when("excluded_seen_at"),
        _created_at(),
        _when("updated_at", nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_hoyolab_links_next_checkin_at", "hoyolab_links", ["next_checkin_at"])
    op.create_index(
        "uq_hoyolab_links_verified_game_uid",
        "hoyolab_links",
        ["game_uid"],
        unique=True,
        postgresql_where=sa.text("game_uid IS NOT NULL"),
    )

    op.create_table(
        "hoyolab_redemptions",
        _link_key(primary_key=True),
        sa.Column("code", sa.Text(), primary_key=True),
        sa.Column("outcome", sa.Text(), nullable=False),
        sa.Column("retcode", sa.Integer()),
        _count("attempts"),
        _when("next_try_at"),
        _when("tried_at"),
    )
    op.create_index("ix_hoyolab_redemptions_code", "hoyolab_redemptions", ["code"])

    op.create_table(
        "hoyolab_jobs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        _link_key(),
        sa.Column("kind", sa.Text(), nullable=False),
        sa.Column("source", sa.Text(), nullable=False),
        sa.Column("code", sa.Text()),
        _word("state", "queued"),
        sa.Column("result", sa.Text()),
        _created_at(),
        _when("not_before"),
        _when("started_at"),
        _when("finished_at"),
    )
    op.create_index("ix_hoyolab_jobs_user_id", "hoyolab_jobs", ["user_id"])
    op.create_index("ix_hoyolab_jobs_state_created_at", "hoyolab_jobs", ["state", "created_at"])

    op.create_table(
        "hoyolab_notices",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        _link_key(),
        sa.Column("kind", sa.Text(), nullable=False),
        sa.Column(
            "details", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")
        ),
        _created_at(),
        _when("delivered_at"),
    )
    op.create_index("ix_hoyolab_notices_user_id", "hoyolab_notices", ["user_id"])

    op.create_table(
        "hoyolab_worker",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=False),
        _when("heartbeat_at"),
        sa.Column("calls_day", sa.Date()),
        _count("calls_today"),
        _count("checkin_calls_today"),
        _count("verify_calls_today"),
        _when("paused_until"),
        sa.Column("pause_reason", sa.Text()),
        _count("pauses_in_a_row"),
        sa.Column(
            "retired_codes",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.CheckConstraint("id = 1", name="ck_hoyolab_worker_single_row"),
    )


def downgrade() -> None:
    op.drop_table("hoyolab_worker")
    op.drop_table("hoyolab_notices")
    op.drop_table("hoyolab_jobs")
    op.drop_table("hoyolab_redemptions")
    op.drop_table("hoyolab_links")
    op.drop_table("hoyolab_usage")
