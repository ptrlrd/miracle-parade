import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0049"
down_revision = "0048"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "anonymous_passports",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("token_hash", sa.Text, nullable=False, unique=True),
        sa.Column("public_token", sa.Text, nullable=False, unique=True),
        sa.Column("name", sa.Text, nullable=False, server_default=sa.text("''")),
        sa.Column("planet_name", sa.Text, nullable=False, server_default=sa.text("''")),
        sa.Column("server", sa.Text, nullable=False, server_default=sa.text("''")),
        sa.Column("star_code", sa.Text, nullable=False, server_default=sa.text("''")),
        sa.Column("uid", sa.Text, nullable=False, server_default=sa.text("''")),
        sa.Column("show_uid", sa.Boolean, nullable=False, server_default=sa.text("false")),
        sa.Column("neighbor", sa.Text, nullable=False, server_default=sa.text("''")),
        sa.Column(
            "friends", postgresql.ARRAY(sa.Text), nullable=False, server_default=sa.text("'{}'")
        ),
        sa.Column("shape", sa.Text, nullable=False, server_default=sa.text("'wide'")),
        sa.Column("theme", sa.Text, nullable=False, server_default=sa.text("'classic'")),
        sa.Column("photo", sa.Text, nullable=False, server_default=sa.text("''")),
        sa.Column("recipe", postgresql.JSONB, nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column("saved_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_anonymous_passports_expires", "anonymous_passports", ["expires_at"])


def downgrade() -> None:
    op.drop_index("ix_anonymous_passports_expires", table_name="anonymous_passports")
    op.drop_table("anonymous_passports")
