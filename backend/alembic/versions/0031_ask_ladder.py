import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0031"
down_revision = "0030"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("asked_questions", sa.Column("signature", sa.Text, nullable=True))
    op.add_column("asked_questions", sa.Column("via", sa.Text, nullable=True))
    op.add_column(
        "asked_questions",
        sa.Column(
            "via_hits", postgresql.JSONB, nullable=False, server_default=sa.text("'{}'::jsonb")
        ),
    )
    op.execute("UPDATE asked_questions SET via = 'model' WHERE covered AND answer <> ''")
    op.create_index("ix_asked_questions_signature", "asked_questions", ["locale", "signature"])


def downgrade() -> None:
    op.drop_index("ix_asked_questions_signature", table_name="asked_questions")
    op.drop_column("asked_questions", "via_hits")
    op.drop_column("asked_questions", "via")
    op.drop_column("asked_questions", "signature")
