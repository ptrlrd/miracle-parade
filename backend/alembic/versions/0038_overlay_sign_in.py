import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

from alembic import op

revision = "0038"
down_revision = "0037"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "overlay_links",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("poll_hash", sa.Text, nullable=False, unique=True),
        sa.Column("code", sa.Text, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "user_id",
            UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=True,
        ),
        sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("claimed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("attempts", sa.Integer, nullable=False, server_default=sa.text("0")),
        sa.Column("token_id", UUID(as_uuid=True), nullable=True),
        sa.Column("port", sa.Integer, nullable=True),
        sa.Column("grant_hash", sa.Text, nullable=True),
    )
    op.create_index("ix_overlay_links_expires_at", "overlay_links", ["expires_at"])
    op.create_table(
        "overlay_tokens",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("token_hash", sa.Text, nullable=False, unique=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_overlay_tokens_user_id", "overlay_tokens", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_overlay_tokens_user_id", table_name="overlay_tokens")
    op.drop_table("overlay_tokens")
    op.drop_index("ix_overlay_links_expires_at", table_name="overlay_links")
    op.drop_table("overlay_links")
