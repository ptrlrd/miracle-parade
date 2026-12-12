import sqlalchemy as sa

from alembic import op

revision = "0036"
down_revision = "0035"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "ask_log",
        sa.Column("source", sa.Text, nullable=False, server_default=sa.text("'site'")),
    )
    op.add_column("ask_log", sa.Column("entry", sa.Text, nullable=True))
    op.create_index("ix_ask_log_source_asked_at", "ask_log", ["source", "asked_at"])


def downgrade() -> None:
    op.drop_index("ix_ask_log_source_asked_at", table_name="ask_log")
    op.drop_column("ask_log", "entry")
    op.drop_column("ask_log", "source")
