import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0026"
down_revision = "0025"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "catch_records",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("creature", sa.Text, nullable=False),
        sa.Column("size_cm", sa.Numeric(6, 2), nullable=False),
        sa.Column("anonymous", sa.Boolean, nullable=False, server_default=sa.text("false")),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column("saved_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("user_id", "creature", name="uq_catch_records_owner_creature"),
        sa.CheckConstraint("size_cm > 0", name="ck_catch_records_size"),
    )
    op.create_index("ix_catch_records_ranking", "catch_records", ["creature", "size_cm"])


def downgrade() -> None:
    op.drop_index("ix_catch_records_ranking", table_name="catch_records")
    op.drop_table("catch_records")
