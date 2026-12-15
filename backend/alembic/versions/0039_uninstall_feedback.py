import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

from alembic import op

revision = "0039"
down_revision = "0038"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "uninstall_feedback",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("reason", sa.Text, nullable=True),
        sa.Column("reason_detail", sa.Text, nullable=True),
        sa.Column("rating", sa.Integer, nullable=True),
        sa.Column("improvement", sa.Text, nullable=True),
        sa.Column("would_return", sa.Text, nullable=True),
        sa.Column("app_version", sa.Text, nullable=True),
        sa.Column("lang", sa.Text, nullable=True),
    )
    op.create_index("ix_uninstall_feedback_created_at", "uninstall_feedback", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_uninstall_feedback_created_at", table_name="uninstall_feedback")
    op.drop_table("uninstall_feedback")
