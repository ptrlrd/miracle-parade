import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0034"
down_revision = "0033"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "code_reports",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("code", sa.Text, nullable=False),
        sa.Column("reporter_hash", sa.Text, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("code", "reporter_hash", name="uq_code_reports_reporter"),
    )
    op.create_index("ix_code_reports_code", "code_reports", ["code"])


def downgrade() -> None:
    op.drop_index("ix_code_reports_code", table_name="code_reports")
    op.drop_table("code_reports")
