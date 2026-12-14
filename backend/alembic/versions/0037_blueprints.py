import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0037"
down_revision = "0036"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "blueprints",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("server", sa.Text, nullable=False, server_default=sa.text("''")),
        sa.Column("title", sa.Text, nullable=False),
        sa.Column("code", sa.Text, nullable=False),
        sa.Column("note", sa.Text, nullable=False, server_default=sa.text("''")),
        sa.Column("creator", sa.Text, nullable=False, server_default=sa.text("''")),
        sa.Column(
            "place_tags",
            postgresql.ARRAY(sa.Integer),
            nullable=False,
            server_default=sa.text("'{}'"),
        ),
        sa.Column(
            "style_tags",
            postgresql.ARRAY(sa.Integer),
            nullable=False,
            server_default=sa.text("'{}'"),
        ),
        sa.Column(
            "pieces", postgresql.JSONB, nullable=False, server_default=sa.text("'[]'::jsonb")
        ),
        sa.Column("piece_count", sa.Integer, nullable=False, server_default=sa.text("0")),
        sa.Column("image", sa.Text, nullable=False, server_default=sa.text("''")),
        sa.Column("likes", sa.Integer, nullable=False, server_default=sa.text("0")),
        sa.Column("reports", sa.Integer, nullable=False, server_default=sa.text("0")),
        sa.Column("hidden", sa.Boolean, nullable=False, server_default=sa.text("false")),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.CheckConstraint(
            "server IN ('', 'america', 'europe', 'asia', 'tw')", name="ck_blueprints_server"
        ),
    )
    op.create_index("ix_blueprints_listing", "blueprints", ["hidden", "created_at"])
    op.create_index("ix_blueprints_owner", "blueprints", ["user_id"])
    for table in ("blueprint_likes", "blueprint_reports"):
        op.create_table(
            table,
            sa.Column(
                "blueprint_id",
                postgresql.UUID(as_uuid=True),
                sa.ForeignKey("blueprints.id", ondelete="CASCADE"),
                primary_key=True,
            ),
            sa.Column(
                "user_id",
                postgresql.UUID(as_uuid=True),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                primary_key=True,
            ),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
        )
    op.execute(
        "INSERT INTO blueprints (id, user_id, title, code, note, created_at, updated_at) "
        "SELECT id, user_id, title, code, note, created_at, saved_at "
        "FROM community_posts WHERE kind = 'blueprint' AND code <> ''"
    )
    op.execute("DELETE FROM community_posts WHERE kind = 'blueprint'")
    op.drop_constraint("ck_community_posts_kind", "community_posts", type_="check")
    op.create_check_constraint(
        "ck_community_posts_kind", "community_posts", "kind IN ('event', 'team')"
    )


def downgrade() -> None:
    op.drop_constraint("ck_community_posts_kind", "community_posts", type_="check")
    op.create_check_constraint(
        "ck_community_posts_kind", "community_posts", "kind IN ('blueprint', 'event', 'team')"
    )
    op.drop_table("blueprint_reports")
    op.drop_table("blueprint_likes")
    op.drop_index("ix_blueprints_owner", table_name="blueprints")
    op.drop_index("ix_blueprints_listing", table_name="blueprints")
    op.drop_table("blueprints")
