import sqlalchemy as sa

from alembic import op

revision = "0040"
down_revision = "0039"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "studio_cards",
        sa.Column("code", sa.Text, primary_key=True),
        sa.Column("key", sa.Text, nullable=False),
        sa.Column("uploader_hash", sa.Text, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("removed", sa.Boolean, nullable=False, server_default=sa.text("false")),
    )
    op.create_index("ix_studio_cards_uploader_hash", "studio_cards", ["uploader_hash"])


def downgrade() -> None:
    op.drop_index("ix_studio_cards_uploader_hash", table_name="studio_cards")
    op.drop_table("studio_cards")
