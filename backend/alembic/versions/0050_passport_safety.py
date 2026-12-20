import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0050"
down_revision = "0049"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("anonymous_passports", sa.Column("look", postgresql.JSONB, nullable=True))
    op.create_table(
        "anonymous_passport_reports",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "passport_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("anonymous_passports.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("reason", sa.Text, nullable=False),
        sa.Column("note", sa.Text, nullable=False, server_default=sa.text("''")),
        sa.Column("reporter_hash", sa.Text, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("passport_id", "reporter_hash", name="uq_anonymous_passport_reporter"),
    )
    op.create_index(
        "ix_anonymous_passport_reports_passport_id", "anonymous_passport_reports", ["passport_id"]
    )
    op.create_index(
        "ix_anonymous_passport_reports_created_at", "anonymous_passport_reports", ["created_at"]
    )


def downgrade() -> None:
    op.drop_table("anonymous_passport_reports")
    op.drop_column("anonymous_passports", "look")
