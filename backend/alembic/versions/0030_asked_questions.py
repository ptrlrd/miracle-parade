import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0030"
down_revision = "0028"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "asked_questions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("question_key", sa.Text, nullable=False),
        sa.Column("locale", sa.Text, nullable=False),
        sa.Column("answer", sa.Text, nullable=False, server_default=sa.text("''")),
        sa.Column(
            "sources", postgresql.JSONB, nullable=False, server_default=sa.text("'[]'::jsonb")
        ),
        sa.Column("covered", sa.Boolean, nullable=False, server_default=sa.text("true")),
        sa.Column("content_version", sa.Text, nullable=False, server_default=sa.text("''")),
        sa.Column("hits", sa.Integer, nullable=False, server_default=sa.text("0")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_asked_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("question_key", "locale", name="uq_asked_questions_key_locale"),
    )
    op.create_index("ix_asked_questions_popular", "asked_questions", ["hits"])


def downgrade() -> None:
    op.drop_index("ix_asked_questions_popular", table_name="asked_questions")
    op.drop_table("asked_questions")
