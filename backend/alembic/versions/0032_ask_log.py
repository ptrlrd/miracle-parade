import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0032"
down_revision = "0031"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "ask_log",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("asked_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("question", sa.Text, nullable=False, server_default=sa.text("''")),
        sa.Column("question_key", sa.Text, nullable=False, server_default=sa.text("''")),
        sa.Column("locale", sa.Text, nullable=False),
        sa.Column("kind", sa.Text, nullable=False),
        sa.Column("via", sa.Text, nullable=False, server_default=sa.text("'none'")),
        sa.Column("answer", sa.Text, nullable=False, server_default=sa.text("''")),
        sa.Column(
            "sources", postgresql.JSONB, nullable=False, server_default=sa.text("'[]'::jsonb")
        ),
        sa.Column("score", sa.Float, nullable=True),
        sa.Column("ms", sa.Integer, nullable=False, server_default=sa.text("0")),
        sa.Column("model_ms", sa.Integer, nullable=True),
        sa.Column("upstream_ms", sa.Integer, nullable=True),
        sa.Column("reasoning_tokens", sa.Integer, nullable=True),
        sa.Column("chat", sa.Text, nullable=True),
    )
    op.create_index("ix_ask_log_asked_at", "ask_log", ["asked_at"])
    op.create_index("ix_ask_log_chat", "ask_log", ["chat"])


def downgrade() -> None:
    op.drop_index("ix_ask_log_chat", table_name="ask_log")
    op.drop_index("ix_ask_log_asked_at", table_name="ask_log")
    op.drop_table("ask_log")
