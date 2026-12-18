import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0046"
down_revision = "0045"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "scan_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column("source", sa.Text, nullable=False),
        sa.Column("signed_in", sa.Boolean, nullable=False),
        sa.Column("pictures", sa.Integer, nullable=False),
        sa.Column("dress_up", sa.Integer, nullable=False),
        sa.Column("ordinary", sa.Integer, nullable=False),
        sa.Column("by_name", sa.Integer, nullable=False),
        sa.Column("by_icon", sa.Integer, nullable=False),
        sa.Column("by_visual", sa.Integer, nullable=False),
        sa.Column("found_nothing", sa.Integer, nullable=False),
        sa.Column("skipped_covered", sa.Integer, nullable=False, server_default=sa.text("0")),
        sa.Column("confidence", sa.Float),
        sa.Column("outcome", sa.Text, nullable=False),
        sa.Column("duration_ms", sa.Integer),
        sa.Column("changed", sa.Integer),
    )
    op.create_index("ix_scan_events_created_at", "scan_events", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_scan_events_created_at", table_name="scan_events")
    op.drop_table("scan_events")
