import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0041"
down_revision = "0040"
branch_labels = None
depends_on = None


def _uuid_fk(name: str, table: str, *, primary: bool = False, nullable: bool = False) -> sa.Column:
    return sa.Column(
        name,
        postgresql.UUID(as_uuid=True),
        sa.ForeignKey(f"{table}.id", ondelete="CASCADE"),
        primary_key=primary,
        nullable=nullable,
    )


def _created() -> sa.Column:
    return sa.Column(
        "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
    )


def upgrade() -> None:
    op.create_table(
        "blueprint_creators",
        _uuid_fk("user_id", "users", primary=True),
        sa.Column("handle", sa.Text, nullable=False, unique=True),
        sa.Column("name", sa.Text, nullable=False),
        sa.Column("bio", sa.Text, nullable=False, server_default=sa.text("''")),
        _created(),
        sa.CheckConstraint("handle ~ '^[a-z0-9][a-z0-9_-]{2,19}$'", name="ck_creator_handle"),
    )
    op.add_column(
        "blueprints",
        sa.Column(
            "images", postgresql.ARRAY(sa.Text), nullable=False, server_default=sa.text("'{}'")
        ),
    )
    op.add_column(
        "blueprints",
        sa.Column(
            "remix_of",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("blueprints.id", ondelete="SET NULL"),
            nullable=True,
        ),
    )
    op.add_column(
        "blueprints",
        sa.Column("comments", sa.Integer, nullable=False, server_default=sa.text("0")),
    )
    op.execute("UPDATE blueprints SET images = ARRAY[image] WHERE image <> ''")
    op.create_index("ix_blueprints_remix_of", "blueprints", ["remix_of"])
    op.create_index("ix_blueprint_likes_recent", "blueprint_likes", ["created_at"])
    op.create_table(
        "blueprint_follows",
        _uuid_fk("follower_id", "users", primary=True),
        _uuid_fk("creator_id", "users", primary=True),
        _created(),
    )
    op.create_index("ix_blueprint_follows_creator", "blueprint_follows", ["creator_id"])
    op.create_table(
        "blueprint_collections",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        _uuid_fk("user_id", "users"),
        sa.Column("title", sa.Text, nullable=False),
        sa.Column("note", sa.Text, nullable=False, server_default=sa.text("''")),
        sa.Column("public", sa.Boolean, nullable=False, server_default=sa.text("true")),
        sa.Column("is_saved", sa.Boolean, nullable=False, server_default=sa.text("false")),
        _created(),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
    )
    op.create_index("ix_blueprint_collections_owner", "blueprint_collections", ["user_id"])
    op.create_index(
        "ux_blueprint_collections_saved",
        "blueprint_collections",
        ["user_id"],
        unique=True,
        postgresql_where=sa.text("is_saved"),
    )
    op.create_table(
        "blueprint_collection_items",
        _uuid_fk("collection_id", "blueprint_collections", primary=True),
        _uuid_fk("blueprint_id", "blueprints", primary=True),
        sa.Column(
            "added_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
    )
    op.create_table(
        "blueprint_comments",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        _uuid_fk("blueprint_id", "blueprints"),
        _uuid_fk("user_id", "users"),
        _uuid_fk("parent_id", "blueprint_comments", nullable=True),
        sa.Column("body", sa.Text, nullable=False),
        sa.Column("reports", sa.Integer, nullable=False, server_default=sa.text("0")),
        sa.Column("hidden", sa.Boolean, nullable=False, server_default=sa.text("false")),
        _created(),
    )
    op.create_index(
        "ix_blueprint_comments_thread", "blueprint_comments", ["blueprint_id", "created_at"]
    )
    op.create_table(
        "blueprint_comment_reports",
        _uuid_fk("comment_id", "blueprint_comments", primary=True),
        _uuid_fk("user_id", "users", primary=True),
        _created(),
    )
    op.create_table(
        "notifications",
        sa.Column("id", sa.BigInteger, primary_key=True, autoincrement=True),
        _uuid_fk("user_id", "users"),
        sa.Column("kind", sa.Text, nullable=False),
        _uuid_fk("actor_id", "users", nullable=True),
        _uuid_fk("blueprint_id", "blueprints", nullable=True),
        _uuid_fk("comment_id", "blueprint_comments", nullable=True),
        _created(),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "kind IN ('like', 'comment', 'reply', 'follow', 'post', 'remix')",
            name="ck_notifications_kind",
        ),
    )
    op.create_index("ix_notifications_inbox", "notifications", ["user_id", "created_at"])


def downgrade() -> None:
    op.drop_table("notifications")
    op.drop_table("blueprint_comment_reports")
    op.drop_table("blueprint_comments")
    op.drop_table("blueprint_collection_items")
    op.drop_table("blueprint_collections")
    op.drop_table("blueprint_follows")
    op.drop_index("ix_blueprint_likes_recent", "blueprint_likes")
    op.drop_index("ix_blueprints_remix_of", "blueprints")
    op.drop_column("blueprints", "comments")
    op.drop_column("blueprints", "remix_of")
    op.drop_column("blueprints", "images")
    op.drop_table("blueprint_creators")
