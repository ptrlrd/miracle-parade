import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0025"
down_revision = "0024"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "community_posts",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("kind", sa.Text, nullable=False),
        sa.Column("title", sa.Text, nullable=False),
        sa.Column("code", sa.Text, nullable=False, server_default=sa.text("''")),
        sa.Column("link", sa.Text, nullable=False, server_default=sa.text("''")),
        sa.Column("server", sa.Text, nullable=False, server_default=sa.text("''")),
        sa.Column("star_code", sa.Text, nullable=False, server_default=sa.text("''")),
        sa.Column("note", sa.Text, nullable=False, server_default=sa.text("''")),
        sa.Column("ends_on", sa.Date, nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column("saved_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("user_id", "kind", name="uq_community_posts_owner_kind"),
        sa.CheckConstraint(
            "kind IN ('blueprint', 'event', 'team')", name="ck_community_posts_kind"
        ),
    )
    op.create_index(
        "ix_community_posts_listing", "community_posts", ["kind", "expires_at", "saved_at"]
    )


def downgrade() -> None:
    op.drop_index("ix_community_posts_listing", table_name="community_posts")
    op.drop_table("community_posts")
