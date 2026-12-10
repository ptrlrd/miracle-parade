import sqlalchemy as sa

from alembic import op

revision = "0033"
down_revision = "0032"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("ask_log", sa.Column("reported_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("ask_log", sa.Column("report_reason", sa.Text, nullable=True))
    op.add_column(
        "ask_log",
        sa.Column("report_note", sa.Text, nullable=False, server_default=sa.text("''")),
    )
    op.add_column("ask_log", sa.Column("handled_at", sa.DateTime(timezone=True), nullable=True))
    op.create_index(
        "ix_ask_log_reported_at",
        "ask_log",
        ["reported_at"],
        postgresql_where=sa.text("reported_at IS NOT NULL"),
    )


def downgrade() -> None:
    op.drop_index("ix_ask_log_reported_at", table_name="ask_log")
    op.drop_column("ask_log", "handled_at")
    op.drop_column("ask_log", "report_note")
    op.drop_column("ask_log", "report_reason")
    op.drop_column("ask_log", "reported_at")
